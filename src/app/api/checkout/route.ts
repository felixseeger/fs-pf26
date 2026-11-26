import { NextRequest, NextResponse } from 'next/server';
import { createPayPalOrder, signCheckoutPayload } from '@/lib/paypal';
import { getCourseBySlug } from '@/lib/wordpress/course';
import { getSiteUrl } from '@/lib/site-config';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_RE = /^[a-z0-9-]+$/i;

export async function POST(request: NextRequest) {
  let body: { courseSlug?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const courseSlug = typeof body.courseSlug === 'string' ? body.courseSlug.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';

  if (!courseSlug || !SLUG_RE.test(courseSlug) || !email || !EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json(
      { error: 'A valid courseSlug and email are required.' },
      { status: 400 }
    );
  }

  // Fetch canonical price from WordPress to prevent tampering
  const course = await getCourseBySlug(courseSlug);
  if (!course?.acf) {
    return NextResponse.json({ error: 'Course not found.' }, { status: 404 });
  }

  const acf = course.acf;
  const priceAmount = acf.price_amount;
  if (priceAmount == null || priceAmount <= 0) {
    return NextResponse.json(
      { error: 'Course has no valid price configured.' },
      { status: 400 }
    );
  }

  // Normalize currency to ISO 4217 (PayPal requires uppercase code, e.g. "EUR")
  const rawCurrency = acf.price_currency || 'EUR';
  const currencyMap: Record<string, string> = { '€': 'EUR', '$': 'USD', '£': 'GBP' };
  const currency = (currencyMap[rawCurrency] ?? rawCurrency).toUpperCase();

  const courseName =
    acf.hero_headline?.replace(/<[^>]*>/g, '').trim() ||
    course.title?.rendered?.replace(/<[^>]*>/g, '').trim() ||
    'Course';

  // PayPal requires amount as a decimal string, e.g. "99.00"
  const amountValue = priceAmount.toFixed(2);

  const origin =
    process.env.NODE_ENV === 'production' ? getSiteUrl() : request.nextUrl.origin;

  const sig = signCheckoutPayload({
    courseSlug,
    email,
    courseName,
    amount: amountValue,
    currency,
  });

  const returnParams = new URLSearchParams({
    courseSlug,
    email,
    courseName,
    amount: amountValue,
    currency,
    sig,
  });

  const returnUrl = `${origin}/api/checkout/capture?${returnParams.toString()}`;
  const cancelUrl = `${origin}/de/courses/signup?course=${encodeURIComponent(courseSlug)}&canceled=true`;

  try {
    const { approveUrl } = await createPayPalOrder({
      amountValue,
      currency,
      description: courseName,
      returnUrl,
      cancelUrl,
    });

    return NextResponse.json({ url: approveUrl });
  } catch (err) {
    console.error('[checkout] PayPal error:', err);
    return NextResponse.json(
      { error: 'Failed to create checkout session.' },
      { status: 500 }
    );
  }
}
