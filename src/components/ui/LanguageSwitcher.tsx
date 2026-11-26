'use client';

import { usePathname as useNextPathname } from 'next/navigation';
import { useState } from 'react';

const FLAG: Record<string, string> = {
  de: 'de',
  en: 'gb',
};

const LOCALES = ['de', 'en'] as const;

const DE_TO_EN_SEGMENTS: Array<[RegExp, string]> = [
  [/^\/ueber-mich(\/|$)/, '/about$1'],
  [/^\/kontakt(\/|$)/, '/contact$1'],
  [/^\/dienstleistungen(\/|$)/, '/services$1'],
];

const EN_TO_DE_SEGMENTS: Array<[RegExp, string]> = [
  [/^\/about(\/|$)/, '/ueber-mich$1'],
  [/^\/contact(\/|$)/, '/kontakt$1'],
  [/^\/services(\/|$)/, '/dienstleistungen$1'],
];

function buildTargetHref(currentPathname: string, targetLocale: string): string {
  // Strip any existing /de or /en prefix
  let rest = currentPathname.replace(/^\/(?:de|en)(?=\/|$)/, '') || '/';

  const rules = targetLocale === 'de' ? EN_TO_DE_SEGMENTS : DE_TO_EN_SEGMENTS;
  for (const [pattern, replacement] of rules) {
    if (pattern.test(rest)) {
      rest = rest.replace(pattern, replacement);
      break;
    }
  }

  return rest === '/' ? `/${targetLocale}` : `/${targetLocale}${rest}`;
}

interface Props {
  locale: string;
  className?: string;
}

export default function LanguageSwitcher({ locale, className = '' }: Props) {
  const nextPathname = useNextPathname() || `/${locale}`;
  const [isNavigating, setIsNavigating] = useState(false);

  function switchTo(target: string) {
    if (target === locale || isNavigating) return;
    setIsNavigating(true);
    const targetUrl = buildTargetHref(nextPathname, target);
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    window.location.assign(`${targetUrl}${search}${hash}`);
  }

  return (
    <div
      className={`inline-flex items-center gap-1 ${className}`}
      role="group"
      aria-label="Language switcher"
    >
      {LOCALES.map((loc) => {
        const isActive = loc === locale;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => switchTo(loc)}
            disabled={isNavigating || isActive}
            aria-label={`Switch to ${loc.toUpperCase()}`}
            aria-pressed={isActive}
            className={[
              'inline-flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-unbounded font-black tracking-widest uppercase transition-all cursor-pointer disabled:cursor-default',
              isActive
                ? 'opacity-100 border border-foreground/30 bg-foreground/5'
                : 'opacity-50 hover:opacity-100 border border-transparent hover:border-foreground/20',
              isNavigating ? 'cursor-wait' : '',
            ].join(' ')}
          >
            <span
              className={`fi fi-${FLAG[loc]} fis rounded-[2px]`}
              aria-hidden="true"
              style={{ fontSize: '1rem' }}
            />
            <span>{loc.toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}
