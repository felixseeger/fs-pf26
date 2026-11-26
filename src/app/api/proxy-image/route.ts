/**
 * Image Proxy Endpoint
 *
 * Fetches images from the configured WordPress uploads directory with CORS headers.
 * Usage: /api/proxy-image?url=https://fs26-back.felixseeger.de/wp-content/uploads/...
 */

import { NextRequest, NextResponse } from 'next/server';

const CACHE_DURATION = 24 * 60 * 60; // 24 hours
const FETCH_TIMEOUT_MS = 10_000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function getAllowedHostnames(): Set<string> {
  const hosts = new Set<string>(['fs26-back.felixseeger.de']);
  const wpUrl = process.env.WORDPRESS_API_URL || process.env.NEXT_PUBLIC_WORDPRESS_API_URL;
  if (wpUrl) {
    try {
      hosts.add(new URL(wpUrl).hostname);
    } catch {
      // Ignore malformed env var
    }
  }
  return hosts;
}

function validateImageUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; status: number; error: string } {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, error: 'Invalid image URL' };
  }

  const allowedHosts = getAllowedHostnames();
  if (!allowedHosts.has(parsedUrl.hostname)) {
    return { ok: false, status: 403, error: 'Host not allowed' };
  }

  const isLocalDev =
    process.env.NODE_ENV !== 'production' &&
    (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1');

  if (parsedUrl.protocol !== 'https:' && !(isLocalDev && parsedUrl.protocol === 'http:')) {
    return { ok: false, status: 403, error: 'Only HTTPS image URLs are allowed' };
  }

  if (parsedUrl.port && !isLocalDev) {
    return { ok: false, status: 403, error: 'Custom ports are not allowed' };
  }

  if (
    !parsedUrl.pathname.startsWith('/wp-content/uploads/') ||
    parsedUrl.pathname.includes('..')
  ) {
    return { ok: false, status: 403, error: 'Only WordPress upload images are allowed' };
  }

  return { ok: true, url: parsedUrl };
}

interface FetchedImage {
  buffer: ArrayBuffer;
  contentType: string;
}

async function fetchImageWithRetry(url: string, retries = 2): Promise<FetchedImage | null> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'NextJS-ImageProxy/1.0',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      // Reject redirects to prevent redirect-based SSRF
      if (response.status >= 300 && response.status < 400) {
        console.error(`[proxy-image] Rejected redirect (${response.status}) for ${url}`);
        return null;
      }

      if (!response.ok) {
        console.error(`[proxy-image] HTTP ${response.status} for ${url}`);
        if (attempt < retries && response.status >= 500) continue;
        return null;
      }

      const rawContentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(rawContentType)) {
        console.error(`[proxy-image] Disallowed Content-Type "${rawContentType}" for ${url}`);
        return null;
      }

      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader && Number(contentLengthHeader) > MAX_IMAGE_BYTES) {
        console.error(`[proxy-image] Image exceeds max size (${contentLengthHeader} bytes) for ${url}`);
        return null;
      }

      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_IMAGE_BYTES) {
        console.error(`[proxy-image] Image payload exceeds max size (${buffer.byteLength} bytes) for ${url}`);
        return null;
      }

      return {
        buffer,
        contentType: rawContentType,
      };
    } catch (error) {
      console.error(`[proxy-image] Attempt ${attempt} failed:`, error instanceof Error ? error.message : error);
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempt - 1) * 500));
      }
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const imageUrl = searchParams.get('url');

    if (!imageUrl) {
      return NextResponse.json(
        { error: 'Missing "url" parameter' },
        { status: 400 }
      );
    }

    const validation = validateImageUrl(imageUrl);
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error },
        { status: validation.status }
      );
    }

    const fetched = await fetchImageWithRetry(validation.url.toString());

    if (!fetched) {
      return NextResponse.json(
        { error: 'Failed to fetch image from WordPress' },
        { status: 502 }
      );
    }

    return new NextResponse(fetched.buffer, {
      headers: {
        'Content-Type': fetched.contentType,
        'Cache-Control': `public, max-age=${CACHE_DURATION}, immutable`,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  } catch (error) {
    console.error('[proxy-image] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
