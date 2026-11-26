# Codebase Audit Findings

**Date:** 2026-11-26  
**Scope:** Security & API reliability, frontend performance & bundle size, WordPress data layer & i18n routing, build safety & repository hygiene.

---

## 1. Critical Findings

### 1.1 SSRF & Open Proxy in `/api/proxy-image`
- **File:** `src/app/api/proxy-image/route.ts`
- **Flaws:**
  - `parsedUrl.hostname.includes('fs26-back.felixseeger.de')` is bypassable via subdomains like `fs26-back.felixseeger.de.attacker.com`.
  - Missing `https:` protocol enforcement, `/wp-content/uploads/` path prefix check, `redirect: 'manual'`, fetch timeout, response byte limit, and upstream `Content-Type` validation.

### 1.2 `vercel.json` Public Caching on `/api/*`, Infinite Redirect Loop, and Cleartext WP Rewrite
- **File:** `vercel.json`
- **Flaws:**
  - `Cache-Control: public, s-maxage=10, stale-while-revalidate=3600` applied globally to `/api/:path*`, risking edge caching of payment capture callbacks (`GET /api/checkout/capture`).
  - `/impress` redirects to `/impress` (infinite redirect loop).
  - `/api/wordpress/:path*` rewrites over unencrypted `http://` and exposes the entire WP REST API under the frontend origin.

### 1.3 Unsigned PayPal Capture Params, Path Interpolation & Dropped Confirmation Emails
- **Files:** `src/app/api/checkout/route.ts`, `src/app/api/checkout/capture/route.ts`, `src/lib/paypal.ts`
- **Flaws:**
  - `returnUrl` passes `courseSlug`, `email`, `courseName`, `amount`, and `currency` as unsigned query params trusted blindly by `/api/checkout/capture`.
  - `orderId` (`token`) is interpolated unvalidated/unencoded into the PayPal API URL path.
  - `sendEnrollmentEmail(...)` is fire-and-forget before `NextResponse.redirect()`, so Vercel serverless freezes/drops the email.
  - Double `decodeURIComponent()` on `searchParams.get(...)` throws uncaught `URIError` on malformed `%`.
  - Uses `request.nextUrl.origin` instead of canonical site URL; no fetch timeout or OAuth token caching in `paypal.ts`.

### 1.4 Open Auto-Reply Spam Relay & HTML/Header Injection in Contact & Email Flow
- **Files:** `src/app/api/contact/route.ts`, `src/lib/email.ts`
- **Flaws:**
  - No rate limiting, honeypot, or strict email/length validation on `/api/contact`.
  - Sends auto-replies to arbitrary user-supplied addresses and interpolates raw user input into HTML templates and email headers (`replyTo`, `subject`).
  - `sendEnrollmentEmail` swallows all errors internally.

### 1.5 WooCommerce Credentials in Query Strings & Unthrottled Order Creation
- **Files:** `src/lib/woocommerce.ts`, `src/app/api/shop/checkout/route.ts`
- **Flaws:**
  - `consumer_key` and `consumer_secret` are passed in URL query strings instead of HTTP Basic `Authorization` headers.
  - No rate limiting or strict validation (integer quantities, email format) on `/api/shop/checkout`.
  - No fetch timeouts in `woocommerce.ts`.

### 1.6 Widespread Unsanitized `dangerouslySetInnerHTML`
- **Scope:** 32 sinks across pages and components inject raw WordPress/WooCommerce HTML without sanitization. `src/lib/utils/content.ts` defines a bypassable regex sanitizer (`sanitizeHtml`), while `dompurify` is only imported in an unused Tambo component.

### 1.7 Misplaced `middleware.ts`, Contradictory i18n Routing & Empty Sitemap
- **Files:** `middleware.ts` (root), `src/i18n/routing.ts`, `src/lib/site-config.ts`, `src/app/sitemap.ts`
- **Flaws:**
  - `middleware.ts` is in the project root instead of `src/middleware.ts`, so Next.js ignores it completely when `src/app/` is used.
  - `routing.ts` uses `localePrefix: 'always'` with localized pathnames while `site-config.ts` strips `/de/` and maps German slugs back to English.
  - `sitemap.ts` passes `per_page: 500` to WordPress REST API (hard max is `100`), causing HTTP 400 errors that silently return `[]` and omit all posts, portfolio items, and courses. It also outputs unlocalized URLs.

### 1.8 `TamboProvider` Full-App Remount, `HomepageHero` SSR Block & `GlobalAsciiImageReveal` Double Downloads
- **Files:** `src/components/providers/TamboProvider.tsx`, `src/components/layout/HomepageHero.tsx`, `src/components/effects/GlobalAsciiImageReveal.tsx`, `src/app/[locale]/layout.tsx`
- **Flaws:**
  - `TamboProvider` switches wrapper from `Fragment` to `TamboProviderBase` after mount, unmounting and remounting the entire app tree on every page load—while registering zero components.
  - `HomepageHero` returns an empty `<div>` until hydrated (`if (!mounted)`), blocking SSR of `<h1>`/hero media, sets `priority` on all 12 carousel slides, and uses invalid `opacity: -30`.
  - `GlobalAsciiImageReveal` hides all images at `opacity: 0`, re-downloads every cross-origin WordPress image through `/api/proxy-image`, and creates uncleaned timers per image.

---

## 2. High-Impact Findings

### 2.1 Zero `next/dynamic` Code-Splitting & Heavy Root Bundles
- Three.js (`~600KB+`) eagerly bundled in root layout via `Header` (`LiquidGradientBackground`), creating up to 4 WebGL contexts on the homepage.
- `Matter.js` (`DestructServicesCard`), `mapbox-gl` (`PropertyMap`), `yet-another-react-lightbox` (`PortfolioCarousel`), and `PreloaderAnimation` are imported statically instead of `next/dynamic(..., { ssr: false })`.
- Both GSAP + ScrollTrigger and Framer Motion load globally in `[locale]/layout.tsx`, plus disabled `Lenis` (`USE_LENIS = false`).
- `globals.css` imports all ~250 countries of `flag-icons.min.css` for 2 locales and has duplicate conflicting `@theme`/`.dark` blocks; `src/app/layout.tsx` loads unused `Geist` and `Geist_Mono` fonts and omits `lang` on `<html>`.

### 2.2 WordPress N+1 & Sequential Fetch Waterfalls
- `Footer.tsx` + `getLegalPages()` fires 15 parallel `/pages?slug=...` requests on every layout render even when `legalMenu` succeeds and discards them.
- `course.ts` `fetchGalleryMediaByIds()` does N individual `/media/${id}` calls instead of `/media?include=...&per_page=100`, and sequentially probes `/courses` then `/course`.
- `sitemap.ts` and `[locale]/layout.tsx` await independent fetches sequentially instead of `Promise.all`.
- `FETCH_TIMEOUT_MS = 25000` across 2–4 sequential fallbacks can stall SSR for 50–100s.

---

## 3. Medium & Low Findings

- **Build checks disabled:** `next.config.ts` sets `eslint: { ignoreDuringBuilds: true }` and `typescript: { ignoreBuildErrors: true }`, hiding real prop/type bugs (`[locale]/page.tsx` `FAQSectionProps`, `RevealHeading.tsx`, `useCourseGallery.ts`, `next-intl` `<Link>` typing, `tsconfig.json` including `taskbox/`, `eslint.config.mjs` unused `coreWebVitals` import).
- **34 unused / dead-code dependencies** in `package.json`, plus `@types/nodemailer` and `@types/three` in `dependencies`.
- **Dead routes & components:** `breadcrumb-test/page.tsx`, `page-with-carousel-example.tsx`, `src/components/tambo/*`, Strudel audio stack, `src/lib/stripe.ts`, duplicate `src/lib/types/wordpress.ts` & `src/lib/utils/wordpress.ts`.
- **Image optimization gaps:** 6 active components use raw `<img>`, 4 `<Image fill />` omit `sizes`, `AboutSectionImage` has below-the-fold `priority`.
- **Other hardening:** `/api/revalidate` secret in query string + non-timing-safe compare + unlocalized paths; JSON-LD `<` breakout risk; `cookies.ts` hardcoded `Secure` & missing domain on delete; 3 lockfiles + `build*.log` + `tmp_*` clutter.
