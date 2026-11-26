import type { ComponentProps } from 'react';
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Re-export locale-aware Link, redirect, useRouter, usePathname, getPathname.
// Widen href/pathname types to accept dynamic WordPress/CMS route strings while
// preserving runtime localized pathname mapping from `routing.pathnames`.
const navigation = createNavigation(routing);

type BaseLinkProps = Omit<ComponentProps<typeof navigation.Link>, 'href'> & {
  href: string | { pathname: string; query?: Record<string, string | number | boolean | undefined> };
};

export const Link = navigation.Link as unknown as React.FC<BaseLinkProps>;
export const usePathname = navigation.usePathname as unknown as () => string;
export const useRouter = navigation.useRouter as unknown as () => {
  push: (href: string, options?: { locale?: string; scroll?: boolean }) => void;
  replace: (href: string, options?: { locale?: string; scroll?: boolean }) => void;
  prefetch: (href: string, options?: { locale?: string }) => void;
  back: () => void;
  forward: () => void;
  refresh: () => void;
};
export const redirect = navigation.redirect as unknown as (args: {
  href: string;
  locale: string;
}) => never;
export const getPathname = navigation.getPathname;
