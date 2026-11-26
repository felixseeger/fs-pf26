'use client';

import React, { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { usePathname } from '@/i18n/navigation';

gsap.registerPlugin(ScrollTrigger);

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    // Refresh ScrollTrigger when layout settles (preloader, dynamic content)
    const refreshId = setTimeout(() => ScrollTrigger.refresh(), 500);
    const onPreloaderComplete = () => ScrollTrigger.refresh();
    window.addEventListener('preloader-complete', onPreloaderComplete);
    return () => {
      window.removeEventListener('preloader-complete', onPreloaderComplete);
      clearTimeout(refreshId);
    };
  }, []);

  // Refresh ScrollTrigger when navigating to homepage (fixes scroll stuck after subpage nav)
  useEffect(() => {
    const isHome = pathname === '/' || !pathname || pathname === '';
    if (isHome) {
      const id = setTimeout(() => ScrollTrigger.refresh(), 300);
      return () => clearTimeout(id);
    }
  }, [pathname]);

  return <>{children}</>;
}
