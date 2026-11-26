# Codebase Optimization & Remediation Plan

Full audit details: [docs/CODEBASE_AUDIT.md](docs/CODEBASE_AUDIT.md)  
Task tracker: [tasks.md](tasks.md)

---

## Phase 1: Critical Security, Payment & Infrastructure Fixes
1. **Lock down `/api/proxy-image`**: Enforce exact allowed hostname (`fs26-back.felixseeger.de` / `WORDPRESS_API_URL` host), `https:` protocol, `/wp-content/uploads/` path prefix, `redirect: 'manual'`, fetch timeout, max response byte cap (10 MB), and upstream `Content-Type` validation (`image/*`, excluding SVG).
2. **Fix `vercel.json`**: Remove global public `Cache-Control` from `/api/:path*` (replace with `no-store` for APIs), remove the `/impress` → `/impress` infinite redirect loop, and upgrade `/api/wordpress/:path*` rewrite to `https://` (or restrict).
3. **Harden PayPal Checkout & Capture**:
   - Sign checkout metadata (`courseSlug`, `email`, `courseName`, `amount`, `currency`) with HMAC-SHA256 using a server secret and verify signature on `/api/checkout/capture`.
   - Validate/encode `orderId` (`token`) before interpolating into PayPal URL.
   - Verify captured PayPal order status and amount/currency; `await` `sendEnrollmentEmail` before redirecting.
   - Remove double `decodeURIComponent`, use canonical site URL, and add fetch timeouts + OAuth token caching in `src/lib/paypal.ts`.
4. **Harden Contact Form & Email Templates**:
   - Add input validation (email format, field lengths, optional honeypot) and basic in-memory rate limiting to `/api/contact`.
   - HTML-escape all dynamic fields in `src/lib/email.ts` and strip CR/LF/angle brackets from email headers (`replyTo`, `subject`).
   - Propagate errors from `sendEnrollmentEmail` instead of silently swallowing them.
5. **Harden WooCommerce & Shop Checkout**:
   - Switch `src/lib/woocommerce.ts` from URL query-string credentials to HTTP Basic `Authorization` header and add `AbortSignal.timeout()`.
   - Add strict validation (positive integer quantities/IDs, email format, bounded item count) and basic rate limiting to `/api/shop/checkout`.
6. **Sanitize CMS HTML & JSON-LD**:
   - Replace regex `sanitizeHtml` in `src/lib/utils/content.ts` with a real SSR-safe HTML sanitizer and apply it to `dangerouslySetInnerHTML` sinks.
   - Escape `<` as `\u003c` in `JsonLd.tsx` and `BreadcrumbJsonLd.tsx`.

## Phase 2: Critical Routing, Sitemap & Rendering Fixes
7. **Fix `next-intl` Middleware & Sitemap**:
   - Move root `middleware.ts` to `src/middleware.ts`.
   - Fix `src/app/sitemap.ts` to respect WP `per_page <= 100` (paginate if needed), run fetches via `Promise.all`, and emit localized `/de/...` and `/en/...` URLs.
   - Fix `/api/revalidate` to accept secret via header (with timing-safe comparison) and revalidate localized routes.
8. **Eliminate Critical Frontend Rendering Regressions**:
   - Remove the `TamboProvider` full-app unmount/remount cycle (remove unused wrapper from `[locale]/layout.tsx` since zero Tambo components are registered/used).
   - Fix `HomepageHero` to render SSR-friendly above-the-fold markup without `if (!mounted)` blank screen, set `priority` only on the active first slide, and fix `opacity: -30`.
   - Disable or opt-in `GlobalAsciiImageReveal` so it no longer double-downloads every cross-origin image and hides LCP images at `opacity: 0`.

## Phase 3: Performance, Bundle Size & Data Waterfalls
9. **Code-Split Heavy Client Libraries**: Lazy-load `LiquidGradientBackground` (Three.js), `PreloaderAnimation`, `DestructServicesCard` (Matter.js), `PropertyMap` (Mapbox GL), and Lightbox via `next/dynamic(..., { ssr: false })`.
10. **Trim Global CSS, Fonts & Disabled Libraries**: Remove unused `Lenis` import & CSS from `SmoothScroll.tsx`/`globals.css`, remove duplicate `@theme` block in `globals.css`, remove unused `Geist`/`Geist_Mono` fonts from `src/app/layout.tsx`, and replace global `flag-icons` CSS with inline SVGs for DE/EN.
11. **Eliminate WordPress Fetch Waterfalls**:
    - Skip `getLegalPages()` (15 parallel requests) in `Footer.tsx` when `legalMenu` is present.
    - Batch `fetchGalleryMediaByIds` in `course.ts` with `/media?include=...&per_page=100`.
    - Parallelize independent fetches in `[locale]/layout.tsx` and tighten `FETCH_TIMEOUT_MS`.

## Phase 4: Type Safety, Dead Code & Repo Hygiene
12. **Fix TypeScript & ESLint Errors & Re-enable Build Checks**: Fix `tsconfig.json` exclusions (`taskbox/`, etc.), `eslint.config.mjs`, `FAQSectionProps`, `RevealHeading.tsx`, `useCourseGallery.ts`, and `next-intl` Link typing; remove `ignoreDuringBuilds` and `ignoreBuildErrors` in `next.config.ts`.
13. **Prune Dead Code, Unused Dependencies & Repo Clutter**: Remove unused packages from `package.json`, delete dead test routes (`breadcrumb-test`, `page-with-carousel-example`), duplicate `src/lib/types/wordpress.ts` & `src/lib/utils/wordpress.ts`, `src/lib/stripe.ts`, extra lockfiles (`package-lock.json`, `yarn.lock`), and root log/tmp files.
14. **Fix Image Optimization & Cookie Utility**: Replace raw `<img>` with `next/image`, add missing `sizes`, remove below-the-fold `priority`, and fix `cookies.ts` `Secure`/domain handling.
