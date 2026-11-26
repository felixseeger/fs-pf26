import { NextRequest, NextResponse } from 'next/server';
import { createWooOrder } from '@/lib/woocommerce';
import { WORDPRESS_API_URL } from '@/lib/wordpress/api';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

type AccountMode = 'login' | 'register' | 'guest';
type PaymentMethod = 'paypal' | 'invoice';

const ALLOWED_ACCOUNT_MODES = new Set<AccountMode>(['login', 'register', 'guest']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LINE_ITEMS = 50;
const MAX_ITEM_QTY = 99;

interface CheckoutCartItem {
  id: string;
  productId: number;
  variationId?: number;
  quantity: number;
}

interface CheckoutRequestBody {
  accountMode: AccountMode;
  paymentMethod: PaymentMethod;
  customer: {
    fullName: string;
    email: string;
    phone?: string;
  };
  items: CheckoutCartItem[];
}

function getPaymentMethodId(method: PaymentMethod): string {
  switch (method) {
    case 'paypal':
      return 'ppcp-gateway';
    case 'invoice':
      return 'invoice';
    default:
      return 'ppcp-gateway';
  }
}

function getPaymentMethodTitle(method: PaymentMethod): string {
  switch (method) {
    case 'paypal':
      return 'PayPal';
    case 'invoice':
      return 'Rechnung';
    default:
      return 'PayPal';
  }
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim().slice(0, 120);
  if (!trimmed) return { firstName: '', lastName: '' };

  const parts = trimmed.split(/\s+/);
  const firstName = parts.shift() ?? '';
  const lastName = parts.join(' ');
  return { firstName, lastName };
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const { allowed, retryAfterSec } = checkRateLimit(`shop-checkout:${ip}`, 10, 10 * 60 * 1000);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many checkout requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  let body: CheckoutRequestBody;

  try {
    body = (await request.json()) as CheckoutRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { accountMode, paymentMethod, customer, items } = body;
  const email = typeof customer?.email === 'string' ? customer.email.trim() : '';

  if (!email || !EMAIL_RE.test(email) || email.length > 254 || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      { error: 'A valid customer email and at least one cart item are required.' },
      { status: 400 }
    );
  }

  if (items.length > MAX_LINE_ITEMS) {
    return NextResponse.json(
      { error: `Maximum of ${MAX_LINE_ITEMS} line items per order.` },
      { status: 400 }
    );
  }

  const lineItems = items
    .filter(
      (item) =>
        Number.isInteger(item.productId) &&
        item.productId > 0 &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        item.quantity <= MAX_ITEM_QTY &&
        (item.variationId == null || (Number.isInteger(item.variationId) && item.variationId > 0))
    )
    .map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      ...(item.variationId ? { variation_id: item.variationId } : {}),
    }));

  if (lineItems.length === 0) {
    return NextResponse.json(
      { error: 'No valid WooCommerce line items found.' },
      { status: 400 }
    );
  }

  const safeAccountMode: AccountMode = ALLOWED_ACCOUNT_MODES.has(accountMode) ? accountMode : 'guest';
  const { firstName, lastName } = splitFullName(customer.fullName || '');
  const paymentId = getPaymentMethodId(paymentMethod);
  const preferredPayment = getPaymentMethodTitle(paymentMethod);
  const customerNote = `Frontend checkout handoff. Account mode: ${safeAccountMode}. Preferred payment method: ${preferredPayment}.`;
  const phone = typeof customer.phone === 'string' ? customer.phone.trim().slice(0, 40) : '';

  try {
    const order = await createWooOrder({
      status: 'pending',
      set_paid: false,
      payment_method: paymentId,
      payment_method_title: preferredPayment,
      customer_note: customerNote,
      billing: {
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
      },
      line_items: lineItems,
    });

    const backendBaseUrl = WORDPRESS_API_URL.replace(/\/+$/, '');
    const redirectUrl =
      order.payment_url ||
      `${backendBaseUrl}/checkout/order-pay/${order.id}/?pay_for_order=true&key=${encodeURIComponent(order.order_key)}`;

    return NextResponse.json({ redirectUrl, orderId: order.id });
  } catch (error) {
    console.error('[shop-checkout] Failed to create WooCommerce order:', error);
    return NextResponse.json(
      { error: 'Failed to create WooCommerce checkout order.' },
      { status: 500 }
    );
  }
}
