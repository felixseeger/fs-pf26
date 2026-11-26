import { NextRequest, NextResponse } from 'next/server';
import { sendContactEmails } from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const { allowed, retryAfterSec } = checkRateLimit(`contact:${ip}`, 5, 10 * 60 * 1000);
  if (!allowed) {
    return NextResponse.json(
      { status: 'rate_limited', message: 'Too many requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: 'validation_failed', message: 'Invalid request body.' },
      { status: 400 }
    );
  }

  // Optional honeypot field: silently accept to avoid tipping off bots
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return NextResponse.json({ status: 'mail_sent', message: 'Your message has been sent.' });
  }

  const fullName = sanitizeString(body.fullName, 120);
  const email = sanitizeString(body.email, 254);
  const subject = sanitizeString(body.subject, 200);
  const service = sanitizeString(body.service, 120);
  const message = sanitizeString(body.message, 5000);
  const heardFrom = sanitizeString(body.heardFrom, 120);

  if (!fullName || !email || !message) {
    return NextResponse.json(
      { status: 'validation_failed', message: 'Name, email, and message are required.' },
      { status: 400 }
    );
  }

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { status: 'validation_failed', message: 'Please provide a valid email address.' },
      { status: 400 }
    );
  }

  try {
    await sendContactEmails({ fullName, email, subject, service, message, heardFrom });
    return NextResponse.json({ status: 'mail_sent', message: 'Your message has been sent.' });
  } catch (err) {
    console.error('[contact] Email send error:', err);
    return NextResponse.json(
      { status: 'mail_failed', message: 'Failed to send message. Please try again later.' },
      { status: 500 }
    );
  }
}
