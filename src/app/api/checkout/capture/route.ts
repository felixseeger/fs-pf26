import { NextRequest, NextResponse } from 'next/server';
import {
  capturePayPalOrder,
  isValidPayPalOrderId,
  verifyCheckoutPayload,
} from '@/lib/paypal';
import { sendEnrollmentEmail } from '@/lib/email';
import { getSiteUrl } from '@/lib/site-config';

/**
 * GET /api/checkout/capture?token=ORDER_ID&PayerID=PAYER_ID&courseSlug=...&email=...&courseName=...&sig=...
 *
 * PayPal redirects here after the buyer approves the payment.
 * We verify the HMAC signature, capture the order, await the confirmation email, then redirect.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token = searchParams.get('token') ?? '';
  const courseSlug = searchParams.get('courseSlug') ?? '';
  const email = searchParams.get('email') ?? '';
  const courseName = searchParams.get('courseName') ?? 'Dein Kurs';
  const amount = searchParams.get('amount') ?? '';
  const currency = searchParams.get('currency') ?? 'EUR';
  const sig = searchParams.get('sig');

  const origin =
    process.env.NODE_ENV === 'production' ? getSiteUrl() : request.nextUrl.origin;
  const cancelRedirect = `${origin}/de/courses/signup?course=${encodeURIComponent(courseSlug)}&canceled=true`;

  if (!token || !isValidPayPalOrderId(token)) {
    return NextResponse.redirect(cancelRedirect);
  }

  if (
    !verifyCheckoutPayload(
      { courseSlug, email, courseName, amount, currency },
      sig
    )
  ) {
    console.error('[capture] Invalid or missing checkout signature.');
    return NextResponse.redirect(cancelRedirect);
  }

  try {
    const captured = await capturePayPalOrder(token);

    if (captured.status !== 'COMPLETED') {
      console.error('[capture] PayPal order not completed:', captured);
      return NextResponse.redirect(cancelRedirect);
    }

    if (
      (captured.capturedAmount && amount && captured.capturedAmount !== amount) ||
      (captured.capturedCurrency && currency && captured.capturedCurrency.toUpperCase() !== currency.toUpperCase())
    ) {
      console.error('[capture] Captured amount/currency mismatch:', {
        expected: { amount, currency },
        actual: { amount: captured.capturedAmount, currency: captured.capturedCurrency },
      });
      return NextResponse.redirect(cancelRedirect);
    }

    if (email) {
      try {
        await sendEnrollmentEmail({ to: email, courseName, orderId: captured.id });
      } catch (err) {
        // Log but don't fail the redirect — payment is already captured
        console.error('[capture] Email send error:', err);
      }
    }

    const successParams = new URLSearchParams({
      ref: captured.id,
      product: courseName,
    });
    if (amount) successParams.set('amount', amount);
    if (currency) successParams.set('currency', currency);

    return NextResponse.redirect(
      `${origin}/de/courses/signup/success?${successParams.toString()}`
    );
  } catch (err) {
    console.error('[capture] PayPal capture error:', err);
    return NextResponse.redirect(cancelRedirect);
  }
}
