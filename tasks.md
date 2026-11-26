# Optimization & Remediation Tasks

> Working through Critical flaws first, then High, Medium, and Low.

## Critical (Phase 1 & 2)

- [x] **1.1** Lock down `src/app/api/proxy-image/route.ts` (exact hostname allowlist, `https:` only, `/wp-content/uploads/` prefix, `redirect: 'manual'`, timeout, max size cap, upstream `Content-Type` validation)
- [x] **1.2** Fix `vercel.json` (remove public CDN caching on `/api/:path*`, remove `/impress` infinite redirect loop, use `https://` for WP rewrite)
- [x] **1.3** Harden PayPal checkout & capture (`src/app/api/checkout/route.ts`, `src/app/api/checkout/capture/route.ts`, `src/lib/paypal.ts`: HMAC-signed return params, validate/encode `orderId`, await enrollment email, remove double `decodeURIComponent`, canonical site URL, fetch timeouts & token caching)
- [x] **1.4** Harden contact form & email templates (`src/app/api/contact/route.ts`, `src/lib/email.ts`: rate limiting, validation, HTML escaping, header injection protection, error propagation)
- [x] **1.5** Harden WooCommerce client & shop checkout (`src/lib/woocommerce.ts`, `src/app/api/shop/checkout/route.ts`: HTTP Basic Auth header instead of query params, fetch timeouts, strict input validation & rate limiting)
- [x] **1.6** Fix JSON-LD script breakout (`src/components/seo/JsonLd.tsx`, `src/components/seo/BreadcrumbJsonLd.tsx`) and strengthen `sanitizeHtml` in `src/lib/utils/content.ts`
- [x] **1.7** Move `middleware.ts` to `src/middleware.ts` so `next-intl` middleware is active
- [x] **1.8** Fix `src/app/sitemap.ts` (`per_page <= 100`, parallel `Promise.all` fetches, localized `/de/` & `/en/` URLs)
- [x] **1.9** Fix `TamboProvider` full-app unmount/remount in `src/app/[locale]/layout.tsx` & `src/components/providers/TamboProvider.tsx`
- [x] **1.10** Fix `HomepageHero` SSR blank screen, remove `priority` from non-first slides, and fix invalid `opacity: -30` (`src/components/layout/HomepageHero.tsx`)
- [x] **1.11** Stop `GlobalAsciiImageReveal` from double-downloading every cross-origin image & blocking LCP (`src/app/[locale]/layout.tsx` / `src/components/effects/GlobalAsciiImageReveal.tsx`)

## High (Phase 3)

- [x] **2.1** Lazy-load heavy client libraries with `next/dynamic(..., { ssr: false })` (`LiquidGradientBackground`, `PreloaderAnimation`, `DestructServicesCard`, `PropertyMap`, `PortfolioCarousel` lightbox)
- [x] **2.2** Remove disabled `Lenis` import/CSS (`SmoothScroll.tsx`, `globals.css`), duplicate `@theme` block in `globals.css`, and unused `Geist`/`Geist_Mono` fonts in `src/app/layout.tsx`
- [x] **2.3** Eliminate WordPress fetch waterfalls (`Footer.tsx` skipping 15-request `getLegalPages` when menu exists, `course.ts` batching `/media?include=...`, `[locale]/layout.tsx` parallelizing fetches, reducing `FETCH_TIMEOUT_MS`)
- [x] **2.4** Harden `/api/revalidate` (header secret, `crypto.timingSafeEqual`, localized paths)

## Medium & Low (Phase 4)

- [x] **3.1** Fix TypeScript & ESLint errors (`tsconfig.json`, `eslint.config.mjs`, `FAQSectionProps`, `RevealHeading.tsx`, `useCourseGallery.ts`, `next-intl` Link types) and re-enable build checks in `next.config.ts`
- [x] **3.2** Fix image optimization (`<img>` → `next/image`, missing `sizes`, below-the-fold `priority`)
- [x] **3.3** Fix `src/lib/cookies.ts` (`Secure` flag on localhost, domain cleanup on delete)
- [x] **3.4** Remove dead routes/files (`breadcrumb-test`, `page-with-carousel-example`, duplicate `src/lib/types/wordpress.ts` & `src/lib/utils/wordpress.ts`, unused `src/lib/stripe.ts`) and prune unused dependencies from `package.json`
- [x] **3.5** Clean up repo clutter (extra lockfiles, `build*.log`, `tmp_*`, duplicate `.gitignore` entries)
