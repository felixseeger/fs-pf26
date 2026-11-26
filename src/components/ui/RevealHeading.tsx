'use client';

import { useMemo, useRef } from 'react';
import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/utils';
import styles from './RevealHeading.module.css';

gsap.registerPlugin(ScrollTrigger);

type AccentTarget = 'first' | 'last' | number | number[];

type RevealHeadingProps<T extends ElementType> = {
  as?: T;
  text: string;
  className?: string;
  accent?: AccentTarget;
  accentClassName?: string;
  animateOnScroll?: boolean;
  scrub?: boolean;
  once?: boolean;
  start?: string;
  end?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
} & Omit<HTMLAttributes<HTMLElement>, 'children'>;

type Token =
  | { type: 'space'; value: string }
  | { type: 'word'; value: string; chars: string[]; wordIndex: number };

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

function splitGraphemes(value: string): string[] {
  if (!segmenter) {
    return Array.from(value);
  }

  return Array.from(segmenter.segment(value), (segment) => segment.segment);
}

function getTokens(text: string): Token[] {
  let wordIndex = 0;

  return text.split(/(\s+)/).filter(Boolean).map((part) => {
    if (/^\s+$/.test(part)) {
      return { type: 'space', value: part };
    }

    const token: Token = {
      type: 'word',
      value: part,
      chars: splitGraphemes(part),
      wordIndex,
    };

    wordIndex += 1;
    return token;
  });
}

function isAccentedWord(wordIndex: number, wordCount: number, accent?: AccentTarget): boolean {
  if (accent === undefined) {
    return false;
  }

  if (accent === 'first') {
    return wordIndex === 0;
  }

  if (accent === 'last') {
    return wordIndex === wordCount - 1;
  }

  if (Array.isArray(accent)) {
    return accent.includes(wordIndex);
  }

  return wordIndex === accent;
}

export default function RevealHeading<T extends ElementType = 'h2'>({
  as,
  text,
  className,
  accent,
  accentClassName,
  animateOnScroll = true,
  scrub = false,
  once = true,
  start = 'top 88%',
  end = 'top 48%',
  delay = 0,
  stagger = 0.018,
  duration = 0.7,
  ...rest
}: RevealHeadingProps<T>) {
  const Tag = (as || 'h2') as ElementType;
  const rootRef = useRef<HTMLElement | null>(null);

  const tokens = useMemo(() => getTokens(text), [text]);
  const wordCount = useMemo(
    () => tokens.filter((token): token is Extract<Token, { type: 'word' }> => token.type === 'word').length,
    [tokens],
  );

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) {
        return;
      }

      const chars = root.querySelectorAll<HTMLElement>('[data-reveal-char]');
      if (!chars.length) {
        return;
      }

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.set(chars, { clearProps: 'all' });
        return;
      }

      const timeline = gsap.timeline({ paused: animateOnScroll || scrub, delay: scrub ? 0 : delay });

      timeline
        .set(chars, {
          x: 80,
          autoAlpha: 0,
          skewX: 16,
          willChange: 'transform, opacity',
        })
        .to(chars, {
          x: 0,
          autoAlpha: 1,
          skewX: 0,
          duration,
          ease: 'power3.out',
          stagger,
          clearProps: 'willChange',
        });

      let trigger: ScrollTrigger | undefined;

      if (scrub) {
        trigger = ScrollTrigger.create({
          trigger: root,
          start,
          end,
          scrub: true,
          animation: timeline,
        });
      } else if (animateOnScroll) {
        trigger = ScrollTrigger.create({
          trigger: root,
          start,
          once,
          onEnter: () => timeline.restart(),
          onLeaveBack: () => {
            if (!once) {
              timeline.pause(0);
            }
          },
        });
      } else {
        timeline.play(0);
      }

      return () => {
        trigger?.kill();
        timeline.kill();
      };
    },
    {
      scope: rootRef,
      dependencies: [animateOnScroll, scrub, once, start, end, delay, stagger, duration, text],
    },
  );

  const Component = Tag as unknown as React.FC<
    React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }
  >;

  return (
    <Component ref={rootRef} className={className} aria-label={text} {...rest}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {tokens.map((token, tokenIndex) => {
          if (token.type === 'space') {
            return (
              <span key={`space-${tokenIndex}`} className={styles.space}>
                {token.value}
              </span>
            );
          }

          const isAccent = isAccentedWord(token.wordIndex, wordCount, accent);

          return (
            <span
              key={`word-${token.wordIndex}-${token.value}`}
              className={cn(styles.word, isAccent && accentClassName)}
            >
              {token.chars.map((char, charIndex) => (
                <span key={`char-${token.wordIndex}-${charIndex}`} className={styles.char} data-reveal-char>
                  {char}
                </span>
              ))}
            </span>
          );
        })}
      </span>
    </Component>
  );
}