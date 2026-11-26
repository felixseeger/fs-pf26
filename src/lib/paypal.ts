/**
 * PayPal REST API v2 helpers — server-side only.
 * Reads PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV from env.
 * Set PAYPAL_ENV=live for production; defaults to sandbox.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

const PAYPAL_ENV = process.env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox';
const PAYPAL_API =
  PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

const PAYPAL_TIMEOUT_MS = 15_000;
const PAYPAL_ORDER_ID_RE = /^[A-Z0-9_-]{8,64}$/i;

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.value;
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !secret) {
    throw new Error(
      'PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET must be set in .env.local.'
    );
  }

  const credentials = Buffer.from(`${clientId}:${secret}`).toString('base64');

  const res = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
    signal: AbortSignal.timeout(PAYPAL_TIMEOUT_MS),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal auth failed ${res.status}: ${text}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  const ttlMs = Math.max(((data.expires_in ?? 300) - 60) * 1000, 30_000);
  cachedToken = { value: data.access_token, expiresAt: Date.now() + ttlMs };
  return data.access_token;
}

function getSigningSecret(): string {
  const secret = process.env.CHECKOUT_SIGNING_SECRET || process.env.PAYPAL_CLIENT_SECRET;
  if (!secret) {
    throw new Error('CHECKOUT_SIGNING_SECRET or PAYPAL_CLIENT_SECRET must be set.');
  }
  return secret;
}

export interface SignedCheckoutPayload {
  courseSlug: string;
  email: string;
  courseName: string;
  amount: string;
  currency: string;
}

function serializePayload(p: SignedCheckoutPayload): string {
  return [p.courseSlug, p.email, p.courseName, p.amount, p.currency].join('\u001f');
}

export function signCheckoutPayload(payload: SignedCheckoutPayload): string {
  return createHmac('sha256', getSigningSecret())
    .update(serializePayload(payload))
    .digest('hex');
}

export function verifyCheckoutPayload(
  payload: SignedCheckoutPayload,
  signature: string | null
): boolean {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = signCheckoutPayload(payload);
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
}

export function isValidPayPalOrderId(orderId: string): boolean {
  return PAYPAL_ORDER_ID_RE.test(orderId);
}

export interface CreateOrderParams {
  amountValue: string;
  currency: string;
  description: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface PayPalOrderResult {
  id: string;
  approveUrl: string;
}

export async function createPayPalOrder(
  params: CreateOrderParams
): Promise<PayPalOrderResult> {
  const token = await getAccessToken();

  const res = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          amount: {
            currency_code: params.currency.toUpperCase(),
            value: params.amountValue,
          },
          description: params.description,
        },
      ],
      application_context: {
        return_url: params.returnUrl,
        cancel_url: params.cancelUrl,
        brand_name: 'Felix Seeger',
        landing_page: 'LOGIN',
        user_action: 'PAY_NOW',
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(PAYPAL_TIMEOUT_MS),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal create order failed ${res.status}: ${text}`);
  }

  const data = (await res.json()) as {
    id: string;
    links: Array<{ href: string; rel: string }>;
  };

  const approveLink = data.links.find((l) => l.rel === 'approve');
  if (!approveLink) {
    throw new Error('PayPal did not return an approve URL.');
  }

  return { id: data.id, approveUrl: approveLink.href };
}

export interface PayPalCaptureResult {
  id: string;
  status: string;
  capturedAmount?: string;
  capturedCurrency?: string;
}

export async function capturePayPalOrder(
  orderId: string
): Promise<PayPalCaptureResult> {
  if (!isValidPayPalOrderId(orderId)) {
    throw new Error('Invalid PayPal order ID format.');
  }

  const token = await getAccessToken();

  const res = await fetch(
    `${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(PAYPAL_TIMEOUT_MS),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal capture failed ${res.status}: ${text}`);
  }

  const data = (await res.json()) as {
    id: string;
    status: string;
    purchase_units?: Array<{
      payments?: {
        captures?: Array<{
          amount?: { value?: string; currency_code?: string };
        }>;
      };
    }>;
  };

  const captureAmount = data.purchase_units?.[0]?.payments?.captures?.[0]?.amount;

  return {
    id: data.id,
    status: data.status,
    capturedAmount: captureAmount?.value,
    capturedCurrency: captureAmount?.currency_code,
  };
}
