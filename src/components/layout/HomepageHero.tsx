'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { WPPortfolioItem } from '@/types/wordpress';
import { Link } from '@/i18n/navigation';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import DotMatrix from '@/components/DotMatrix/DotMatrix';
import RevealHeading from '@/components/ui/RevealHeading';
import { sanitizeHtml, stripHtml } from '@/lib/utils/content';

const PixelatedVideoSlide = dynamic(
  () => import('@/components/Pixelated/PixelatedVideoSlide'),
  { ssr: false }
);

interface HomepageHeroProps {
  items?: WPPortfolioItem[];
  /** ACF: first slide pixelated title (falls back to first portfolio item title) */
  slideTitle?: string;
  /** ACF: small badge/pill text above the title */
  slideBadge?: string;
  /** ACF: subtitle/description text below the title */
  slideSubtitle?: string;
  /** ACF: primary CTA button label */
  slideCtaLabel?: string;
  /** ACF: primary CTA button URL */
  slideCtaUrl?: string;
  /** ACF: scroll-down hint label (default: "Scroll to explore") */
  scrollHintText?: string;
}

const HERO_REF_MP4 = '/fs-pf-26.mp4';

export default function HomepageHero({
  items = [],
  slideTitle,
  slideBadge,
  slideSubtitle,
  slideCtaLabel,
  slideCtaUrl,
  scrollHintText,
}: HomepageHeroProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(true);

  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: true,
      duration: 40,
      skipSnaps: false
    },
    [
      Autoplay({ delay: 7000, stopOnInteraction: false, stopOnMouseEnter: true })
    ]
  );

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  useEffect(() => {
    setMounted(true);

    // Returning visitors (or subpage navigation): show content immediately.
    // First-time visitors: wait for the preloader-complete event so hero text
    // appears exactly when the preloader finishes — no hardcoded guessing.
    const skipIntro = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('homePreloaderShown');
    let contentTimer = 0;
    const onPreloaderDone = () => setShowContent(true);
    if (skipIntro) {
      setShowContent(true);
    } else {
      window.addEventListener('preloader-complete', onPreloaderDone, { once: true });
      // Safety fallback: if event never fires (tab backgrounded, reduced motion, etc.)
      contentTimer = window.setTimeout(onPreloaderDone, 6000);
    }

    // Hide scroll hint when user scrolls past hero
    const handleScroll = () => {
      const scrollThreshold = window.innerHeight * 0.5;
      if (window.scrollY > scrollThreshold) {
        setShowScrollHint(false);
      } else {
        setShowScrollHint(true);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    if (!emblaApi) return () => {
      clearTimeout(contentTimer);
      window.removeEventListener('preloader-complete', onPreloaderDone);
      window.removeEventListener('scroll', handleScroll);
    };
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);

    return () => {
      clearTimeout(contentTimer);
      window.removeEventListener('preloader-complete', onPreloaderDone);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [emblaApi, onSelect]);

  const scrollTo = useCallback((index: number) => {
    if (emblaApi) emblaApi.scrollTo(index);
  }, [emblaApi]);

  const hasPortfolioSlides = Array.isArray(items) && items.length > 0;
  const displayItems = hasPortfolioSlides ? items : ([{ id: 0, title: { rendered: 'Felix Seeger' }, excerpt: { rendered: '' }, slug: '' }] as unknown as typeof items);
  // Use ACF slide title if set, otherwise fall back to first portfolio item title
  const firstItemTitle = slideTitle
    ? slideTitle.trim()
    : (displayItems[0]?.title?.rendered ?? 'Felix Seeger').replace(/<[^>]*>/g, '').trim();
  const slideCount = hasPortfolioSlides ? 1 + items.length : 1;

  return (
    <section
      id="hero"
      className="relative w-full h-screen overflow-hidden bg-zinc-950"
    >
      {/* Hero viewport */}
      <div className="relative w-full h-screen overflow-hidden">
        {/* DotMatrix animated reveal - reveals after loading state completes */}
        <div className="absolute inset-0 z-[2] pointer-events-none">
          {showContent && (
            <DotMatrix
              color="#a3e635"
              delay={0}
              speed={0.02}
              dotSize={2}
              spacing={20}
              opacity={0.15}
            />
          )}
        </div>


        {/* Embla Viewport: Pixelated slide first, then portfolio images */}
        {(
          <div className="absolute inset-0 z-[1] overflow-hidden" ref={emblaRef}>
            <div className="flex h-full">
              {/* First slide: pixelated video + text effect (client-only WebGL) */}
              <div key="hero-slide-pixelated" className="flex-none w-full h-full relative">
                {mounted && (
                  <PixelatedVideoSlide
                    videoSrc={HERO_REF_MP4}
                    text={firstItemTitle}
                    className="w-full h-full"
                  />
                )}
              </div>
              {hasPortfolioSlides && items.map((item, idx) => {
                const featuredImage = item._embedded?.['wp:featuredmedia']?.[0];
                return (
                  <div key={`hero-slide-${item.id}`} className="flex-none w-full h-full relative">
                    <div className="featured-image-write-in absolute inset-0">
                      {featuredImage?.source_url && (
                        <Image
                          src={featuredImage.source_url}
                          alt={featuredImage.alt_text || item.title.rendered}
                          fill
                          className="object-cover"
                          priority={idx === 0}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          sizes="100vw"
                        />
                      )}
                      <div className="absolute inset-0 z-1 bg-black/55" />
                      <div className="absolute inset-0 z-1 bg-gradient-to-t from-black/90 via-black/45 to-black/30" />
                      <div className="absolute inset-0 z-1 bg-[radial-gradient(circle_at_20%_80%,rgba(233,255,19,0.08),transparent_70%)] opacity-60" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Content Layer */}
        <div className="container-custom relative z-10 w-full h-full flex items-center pointer-events-none">
          <h1 className="sr-only">Felix Seeger — Web design, development, and digital strategy</h1>
          <AnimatePresence mode="wait">
            {showContent && (() => {
              // Slide 0 is always the pixelated first slide (ACF-driven)
              // Slides 1..n map to portfolio items[0..n-1]
              if (selectedIndex === 0) {
                // First slide: use ACF props, fall back to defaults
                const badge = slideBadge || 'Portfolio';
                const title = slideTitle ?? (displayItems[0]?.title?.rendered ?? 'Felix Seeger');
                const subtitle = slideSubtitle || displayItems[0]?.excerpt?.rendered || '';
                const ctaLabel = slideCtaLabel || 'View Portfolio';
                const ctaHref = slideCtaUrl || '/portfolio';

                return (
                  <motion.div
                    key="hero-content-slide-0"
                    className="w-full max-w-4xl pointer-events-auto pt-24 pb-28 px-6 md:px-20 lg:px-24"
                    initial={{ opacity: 0, x: -40 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 40 }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25, duration: 0.5 }}
                    >
                      <span className="inline-block max-w-xs truncate px-4 py-1.5 md:px-5 md:py-2 mb-5 md:mb-6 text-[9px] md:text-[10px] font-black tracking-[0.3em] uppercase bg-black/40 backdrop-blur-md border border-white/25 text-white rounded-full">
                        {badge}
                      </span>
                      <RevealHeading
                        as="h2"
                        text={stripHtml(title)}
                        className="text-[clamp(2rem,5.5vw,5.5rem)] font-unbounded font-black leading-[0.95] text-white mb-5 md:mb-8 drop-shadow-2xl uppercase italic tracking-tight break-words hyphens-auto"
                      />
                      {subtitle && (
                        <div
                          className="text-sm sm:text-base md:text-lg lg:text-xl text-zinc-200 max-w-2xl font-medium leading-relaxed mb-6 md:mb-10 line-clamp-3 drop-shadow-lg font-poppins"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(subtitle) }}
                        />
                      )}
                      <div className="flex flex-wrap gap-3 md:gap-5">
                        <Link
                          href={ctaHref}
                          className="group relative px-7 py-3.5 md:px-10 md:py-4 bg-primary text-primary-foreground font-unbounded font-black text-[10px] md:text-xs tracking-widest uppercase hover:scale-105 transition-all duration-300 rounded-full"
                        >
                          {ctaLabel}
                        </Link>
                        {hasPortfolioSlides && ctaHref !== '/portfolio' && (
                          <Link
                            href="/portfolio"
                            className="px-7 py-3.5 md:px-10 md:py-4 border border-white/30 bg-black/30 text-white font-unbounded font-black text-[10px] md:text-xs tracking-widest uppercase hover:bg-white/15 transition-all duration-300 rounded-full backdrop-blur-md"
                          >
                            Explore All
                          </Link>
                        )}
                      </div>
                    </motion.div>
                  </motion.div>
                );
              }

              // Portfolio slides (index 1..n → items[0..n-1])
              const portfolioIndex = selectedIndex - 1;
              const item = hasPortfolioSlides ? items[portfolioIndex] : null;
              if (!item) return null;

              const categories = item._embedded?.['wp:term']?.[0] || [];

              return (
                <motion.div
                  key={`hero-content-${item.id}`}
                  className="w-full max-w-4xl pointer-events-auto pt-24 pb-28 px-6 md:px-20 lg:px-24"
                  initial={{ opacity: 0, x: -40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 40 }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25, duration: 0.5 }}
                  >
                    {categories.length > 0 ? (
                      <div className="flex flex-wrap gap-2 mb-5 md:mb-6">
                        {categories.map((cat) => (
                          <span
                            key={cat.id}
                            className="inline-block px-4 py-1.5 md:px-5 md:py-2 text-[9px] md:text-[10px] font-black tracking-[0.3em] uppercase bg-black/40 backdrop-blur-md border border-white/25 text-white rounded-full"
                          >
                            {cat.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-block px-4 py-1.5 md:px-5 md:py-2 mb-5 md:mb-6 text-[9px] md:text-[10px] font-black tracking-[0.3em] uppercase bg-black/40 backdrop-blur-md border border-white/25 text-white rounded-full">
                        Portfolio
                      </span>
                    )}
                    <RevealHeading
                      as="h2"
                      text={stripHtml(item.title.rendered)}
                      className="text-[clamp(2rem,5.5vw,5.5rem)] font-unbounded font-black leading-[0.95] text-white mb-5 md:mb-8 drop-shadow-2xl uppercase italic tracking-tight break-words hyphens-auto"
                    />
                    {item.excerpt?.rendered && (
                      <div
                        className="text-sm sm:text-base md:text-lg lg:text-xl text-zinc-200 max-w-2xl font-medium leading-relaxed mb-6 md:mb-10 line-clamp-3 drop-shadow-lg font-poppins"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.excerpt.rendered) }}
                      />
                    )}
                    <div className="flex flex-wrap gap-3 md:gap-5">
                      <Link
                        href={`/portfolio/${item.slug}`}
                        className="group relative px-7 py-3.5 md:px-10 md:py-4 bg-primary text-primary-foreground font-unbounded font-black text-[10px] md:text-xs tracking-widest uppercase hover:scale-105 transition-all duration-300 rounded-full"
                      >
                        View Case Study
                      </Link>
                      <Link
                        href="/portfolio"
                        className="px-7 py-3.5 md:px-10 md:py-4 border border-white/30 bg-black/30 text-white font-unbounded font-black text-[10px] md:text-xs tracking-widest uppercase hover:bg-white/15 transition-all duration-300 rounded-full backdrop-blur-md"
                      >
                        Explore All
                      </Link>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
          </AnimatePresence>
        </div>

        {/* Slide Navigation — when more than one slide */}
        {slideCount > 1 && (
          <>
            {/* Desktop Arrow Navigation - Absolute Sides */}
            <button
              onClick={scrollPrev}
              className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-md text-white transition-all duration-300 border border-white/20 z-20 group"
              aria-label="Previous slide"
            >
              <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
            </button>
            <button
              onClick={scrollNext}
              className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-md text-white transition-all duration-300 border border-white/20 z-20 group"
              aria-label="Next slide"
            >
              <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
            </button>

            {/* Mobile Arrow Navigation - Bottom Left (never overlaps headline) */}
            <div className="flex md:hidden absolute bottom-6 left-6 items-center gap-2 z-20">
              <button
                onClick={scrollPrev}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-black/50 backdrop-blur-md text-white border border-white/20"
                aria-label="Previous slide"
              >
                <ArrowLeft size={18} />
              </button>
              <button
                onClick={scrollNext}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-black/50 backdrop-blur-md text-white border border-white/20"
                aria-label="Next slide"
              >
                <ArrowRight size={18} />
              </button>
            </div>

            {/* Bottom Controls (Dots + Counter) */}
            <div className="absolute bottom-6 right-6 lg:right-12 flex items-center gap-6 z-20">
              <div className="hidden xl:flex gap-2">
                {Array.from({ length: slideCount }).map((_, index) => (
                  <button
                    key={`nav-dot-${index}`}
                    onClick={() => scrollTo(index)}
                    className={`h-1.5 transition-all duration-500 rounded-full shadow-sm ${selectedIndex === index ? 'w-10 bg-primary' : 'w-3 bg-white/25 hover:bg-white/50'
                      }`}
                    aria-label={`Go to slide ${index + 1}`}
                  />
                ))}
              </div>
              <div className="text-white font-unbounded text-lg font-black tabular-nums tracking-tighter flex items-baseline gap-1">
                <span className="text-primary text-xl">{String(selectedIndex + 1).padStart(2, '0')}</span>
                <span className="opacity-30 text-xs">/</span>
                <span className="opacity-50 text-xs">{String(slideCount).padStart(2, '0')}</span>
              </div>
            </div>
          </>
        )}

      </div>

      {/* Scroll Hint - Bottom center of Hero, clear of dots/counter */}
      <AnimatePresence>
        {showScrollHint && (
          <motion.button
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            onClick={() => {
              setShowScrollHint(false);
              const nextSection = document.getElementById('about') || document.getElementById('portfolio') || document.getElementById('services');
              if (nextSection) {
                nextSection.scrollIntoView({ behavior: 'smooth' });
              } else {
                window.scrollTo({ top: window.innerHeight, behavior: 'smooth' });
              }
            }}
            className="absolute left-1/2 -translate-x-1/2 bottom-6 hidden lg:flex flex-col items-center gap-2 z-20 cursor-pointer group"
            aria-label="Scroll to explore"
          >
            <span className="text-white/70 group-hover:text-white text-[10px] font-black tracking-[0.4em] uppercase transition-colors duration-300">
              {scrollHintText || 'Scroll to explore'}
            </span>
            <motion.span
              animate={{ y: [0, 6, 0] }}
              transition={{
                y: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
              }}
              className="text-white/70 group-hover:text-white transition-colors duration-300"
            >
              <ChevronDown size={20} strokeWidth={1.5} />
            </motion.span>
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}
