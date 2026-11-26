'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { Link } from '@/i18n/navigation';
import { WPPortfolioItem } from '@/types/wordpress';
import PortfolioCategoryFilter from '@/components/portfolio/PortfolioCategoryFilter';
import { getCategoriesFromPortfolioItems, filterPortfolioItemsByCategory } from '@/lib/portfolio-utils';
import styles from './Portfolio3D.module.css';

type Portfolio3DProps = {
  items: WPPortfolioItem[];
  maxItems?: number;
};

type TunnelItem = {
  id: number;
  href: string;
  title: string;
  imageUrl: string;
  alt: string;
};

const CONFIG = {
  layerGap: 2200,
  // How many layer gaps the tunnel travels while the section scrolls past.
  scrollTravelLayers: 2.5,
  minLayers: 6,
  perLayer: 4,
  radiusX: 385,
  radiusY: 265,
  offsetX: 90,
  offsetY: 110,
};

export default function Portfolio3D({ items, maxItems = 12 }: Portfolio3DProps) {
  const layerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);

  const categories = useMemo(() => getCategoriesFromPortfolioItems(items), [items]);
  const filteredItems = useMemo(
    () => filterPortfolioItemsByCategory(items, selectedCategoryId),
    [items, selectedCategoryId]
  );

  const tunnelItems = useMemo<TunnelItem[]>(() => {
    return filteredItems
      .map((item) => {
        const featuredImage = item._embedded?.['wp:featuredmedia']?.[0];
        if (!featuredImage?.source_url) return null;
        return {
          id: item.id,
          href: `/portfolio/${item.slug}`,
          title: item.title?.rendered?.replace(/<[^>]*>/g, '').trim() || 'Project',
          imageUrl: featuredImage.source_url,
          alt: featuredImage.alt_text || item.title?.rendered || 'Portfolio image',
        };
      })
      .filter((item): item is TunnelItem => item !== null)
      .slice(0, maxItems);
  }, [filteredItems, maxItems]);

  const contentLayerCount = Math.max(1, Math.ceil(tunnelItems.length / CONFIG.perLayer));
  const totalLayerCount = Math.max(contentLayerCount, CONFIG.minLayers);
  const tunnelDepth = totalLayerCount * CONFIG.layerGap;
  const visibleDepth = 3 * CONFIG.layerGap;
  const exitPoint = 1500;
  const initialScroll = 750;

  const layerMatrix = useMemo(() => {
    return Array.from({ length: totalLayerCount }, (_, layerIndex) => {
      const imageStartIndex = (layerIndex % contentLayerCount) * CONFIG.perLayer;

      return Array.from({ length: CONFIG.perLayer }, (_, itemIndex) => {
        const item = tunnelItems[imageStartIndex + itemIndex];
        if (!item) return null;

        const angle = (itemIndex / CONFIG.perLayer) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(angle) * CONFIG.radiusX - CONFIG.offsetX;
        const y = Math.sin(angle) * CONFIG.radiusY - CONFIG.offsetY;

        return { ...item, x, y };
      }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    });
  }, [contentLayerCount, totalLayerCount, tunnelItems]);

  useEffect(() => {
    const spotlight = spotlightRef.current;
    if (!spotlight || tunnelItems.length === 0) return;
    // CSS hides the spotlight on mobile; the snap rail handles that breakpoint
    if (window.matchMedia('(max-width: 767px)').matches) return;

    const layers = layerRefs.current;
    const state = { scroll: initialScroll };
    let targetScroll = initialScroll;
    let activeTween: gsap.core.Tween | null = null;

    const calculateOverlay = (z: number) => {
      if (z > exitPoint) return 1;
      if (z > 0) return z / exitPoint;
      if (z > -visibleDepth) {
        const progress = Math.abs(z) / visibleDepth;
        return progress * progress;
      }
      return 1;
    };

    const renderTunnel = () => {
      layers.forEach((layerEl, index) => {
        if (!layerEl) return;

        const baseZ = -index * CONFIG.layerGap;
        let z = baseZ + state.scroll;
        z = ((z % tunnelDepth) + tunnelDepth) % tunnelDepth;
        z = z - tunnelDepth + exitPoint;

        const overlay = calculateOverlay(z);

        gsap.set(layerEl, {
          z,
          '--overlay': Math.min(1, Math.max(0, overlay)),
          visibility: overlay >= 1 ? 'hidden' : 'visible',
        });
      });
    };

    renderTunnel();

    // Capture wheel events ONLY when the pointer is inside the 3D spotlight grid:
    // preventDefault() locks the page in place while zooming through the tunnel.
    // Scrolling beside/outside the grid scrolls the page normally.
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      targetScroll += delta * 2.4;

      activeTween?.kill();
      activeTween = gsap.to(state, {
        scroll: targetScroll,
        duration: 0.45,
        ease: 'power2.out',
        onUpdate: renderTunnel,
      });
    };

    spotlight.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      spotlight.removeEventListener('wheel', handleWheel);
      activeTween?.kill();
    };
  }, [exitPoint, initialScroll, totalLayerCount, tunnelDepth, tunnelItems.length, visibleDepth]);

  if (tunnelItems.length === 0) return null;

  return (
    <section className={styles.section} id="selected-works">
      <div className={styles.inner}>
        <header className={styles.header}>
          <span className={styles.eyebrow}>Portfolio</span>
          <h2 className={styles.title}>Selected Works</h2>
          <p className={styles.description}>
            Scroll or swipe through the tunnel to zoom across recent projects, then open a card to dive into the full case study.
          </p>
        </header>

        {categories.length > 0 && (
          <div className={styles.filterWrap}>
            <PortfolioCategoryFilter
              categories={categories}
              selectedId={selectedCategoryId}
              onSelect={setSelectedCategoryId}
            />
          </div>
        )}

        {tunnelItems.length > 0 ? (
          <>
            {/* Desktop: 3D zoom tunnel */}
            <div className={styles.spotlight} ref={spotlightRef}>
              <div className={styles.tunnel}>
                {layerMatrix.map((layerItems, layerIndex) => (
                  <div
                    className={styles.layer}
                    key={`layer-${layerIndex}`}
                    ref={(el) => { layerRefs.current[layerIndex] = el; }}
                  >
                    {layerItems.map((item) => (
                      <Link
                        key={`${layerIndex}-${item.id}-${item.x}-${item.y}`}
                        href={item.href}
                        className={styles.item}
                        style={{ left: `${item.x}px`, top: `${item.y}px` }}
                        aria-label={`Open project ${item.title}`}
                      >
                        <img src={item.imageUrl} alt={item.alt} loading="lazy" />
                        <p className={styles.itemTitle}>{item.title}</p>
                        <div className={styles.itemOverlay} />
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile: horizontal snap rail */}
            <div className={styles.mobileRail}>
              <div className={styles.mobileScroller}>
                {tunnelItems.map((item) => (
                  <Link key={`mobile-${item.id}`} href={item.href} className={styles.mobileCard}>
                    <img src={item.imageUrl} alt={item.alt} loading="lazy" />
                    <span className={styles.mobileCardTitle}>{item.title}</span>
                  </Link>
                ))}
              </div>
              <div className={styles.mobileEdgeFade} aria-hidden="true" />
            </div>
          </>
        ) : (
          <div className={styles.emptyState}>
            <p>No projects found for this category yet.</p>
            <button type="button" onClick={() => setSelectedCategoryId(null)}>
              Show all projects
            </button>
          </div>
        )}

        <div className={styles.footerRow}>
          <p className={`${styles.hint} ${styles.hintDesktop}`}>Scroll to move through projects</p>
          <p className={`${styles.hint} ${styles.hintMobile}`}>Swipe to explore projects</p>
          <Link href="/portfolio" className={styles.allLink}>
            View all projects
          </Link>
        </div>
      </div>
    </section>
  );
}
