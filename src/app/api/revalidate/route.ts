import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

/** Map WordPress post types to localized frontend paths. */
const POST_TYPE_PATHS: Record<string, string[]> = {
  post: ['/de/blog', '/en/blog'],
  page: ['/de', '/en'],
  portfolio: ['/de/portfolio', '/en/portfolio'],
  service: ['/de/dienstleistungen', '/de/services', '/en/services'],
  course: ['/de/courses', '/en/courses'],
};

const SLUG_RE = /^[a-z0-9-]+$/i;

function timingSafeCompare(provided: string, expected: string): boolean {
  const hashA = createHash('sha256').update(provided).digest();
  const hashB = createHash('sha256').update(expected).digest();
  return timingSafeEqual(hashA, hashB);
}

function isValidRelativePath(value: string): boolean {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('..') && value.length <= 200;
}

/**
 * Extract localized paths to revalidate from a WordPress webhook payload.
 * Supports both WP Webhooks and manual curl calls.
 */
function getPathsFromPayload(body: Record<string, unknown> | null): string[] {
  if (!body) return ['/de', '/en'];

  // Explicit path override — allows manual curl calls like {"path": "/de/dienstleistungen"}
  if (typeof body.path === 'string' && isValidRelativePath(body.path.trim())) {
    const clean = body.path.trim();
    if (clean.startsWith('/de') || clean.startsWith('/en')) {
      return [clean];
    }
    return [`/de${clean === '/' ? '' : clean}`, `/en${clean === '/' ? '' : clean}`];
  }

  const post = body.post as Record<string, unknown> | undefined;
  const data = body.data as Record<string, unknown> | undefined;

  const postType =
    (body.post_type as string) ??
    (post?.post_type as string | undefined) ??
    (data?.post_type as string | undefined);

  if (postType && POST_TYPE_PATHS[postType]) {
    const paths = [...POST_TYPE_PATHS[postType]];

    const rawSlug =
      (body.post_name as string) ??
      (body.slug as string) ??
      (post?.post_name as string | undefined);

    if (typeof rawSlug === 'string' && SLUG_RE.test(rawSlug.trim())) {
      const slug = rawSlug.trim();
      for (const base of [...paths]) {
        const detail = `${base}/${slug}`;
        if (!paths.includes(detail)) paths.push(detail);
      }
    }

    return paths;
  }

  return ['/de', '/en'];
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const { allowed, retryAfterSec } = checkRateLimit(`revalidate:${ip}`, 30, 60 * 1000);
  if (!allowed) {
    return NextResponse.json(
      { message: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  const expectedSecret = process.env.REVALIDATION_SECRET;
  // Prefer header-based secret; retain query param fallback for legacy WP webhooks
  const providedSecret =
    request.headers.get('x-revalidation-secret') ||
    request.nextUrl.searchParams.get('secret');

  if (!expectedSecret || !providedSecret || !timingSafeCompare(providedSecret, expectedSecret)) {
    return NextResponse.json({ message: 'Invalid secret' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const paths = getPathsFromPayload(body);

  for (const p of paths) {
    revalidatePath(p, 'page');
  }

  return NextResponse.json({ revalidated: true, paths });
}
