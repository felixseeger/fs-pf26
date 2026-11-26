'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const ASCII_CHARS = '........:::=+xX#0369';
const FONT_SIZE = 14;
const ASCII_COLUMNS = 25;
const IMAGE_STAGGER_MS = 100;
const CELL_APPEAR_MS = 2;
const SCRAMBLE_COUNT = 10;
const SCRAMBLE_SPEED_MS = 100;
const REVEAL_DELAY_MS = 0;

const measureCtx = typeof document !== 'undefined'
  ? document.createElement('canvas').getContext('2d')
  : null;
if (measureCtx) {
  measureCtx.font = `${FONT_SIZE}px monospace`;
}

const CHAR_WIDTH = measureCtx ? Math.ceil(measureCtx.measureText('M').width) : 9;
const CHAR_HEIGHT = FONT_SIZE;
const DENSE_CHAR_INDEX = ASCII_CHARS.lastIndexOf('.');
const DENSE_CHARS = ASCII_CHARS.slice(DENSE_CHAR_INDEX + 1).split('');

type AsciiGrid = {
  asciiGrid: string[][];
  brightnessGrid: number[][];
  rows: number;
};

function isSameOriginUrl(src: string) {
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

function getProxyImageUrl(src: string) {
  return `/api/proxy-image?url=${encodeURIComponent(src)}`;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    image.src = src;
  });
}

function clampCharIndex(brightness: number) {
  return Math.min(
    ASCII_CHARS.length - 1,
    Math.floor((1 - brightness) * ASCII_CHARS.length),
  );
}

function calculateRows(targetWidth: number, targetHeight: number) {
  if (targetWidth <= 0 || targetHeight <= 0) return ASCII_COLUMNS;
  const targetAspect = targetHeight / targetWidth;
  const rowEstimate = ASCII_COLUMNS * targetAspect * (CHAR_WIDTH / CHAR_HEIGHT);
  return Math.max(8, Math.round(rowEstimate));
}

function getVisibleCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
) {
  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = targetWidth / targetHeight;

  let cropX = 0;
  let cropY = 0;
  let cropWidth = sourceWidth;
  let cropHeight = sourceHeight;

  if (sourceAspect > targetAspect) {
    cropWidth = sourceHeight * targetAspect;
    cropX = (sourceWidth - cropWidth) / 2;
  } else {
    cropHeight = sourceWidth / targetAspect;
    cropY = (sourceHeight - cropHeight) / 2;
  }

  return { cropX, cropY, cropWidth, cropHeight };
}

async function imageToAsciiGrid(img: HTMLImageElement): Promise<AsciiGrid | null> {
  if (!img.naturalWidth || !img.naturalHeight) return null;

  const targetWidth = img.clientWidth || img.naturalWidth;
  let targetHeight = img.clientHeight;
  if (!targetHeight) {
    // clientHeight is 0 (e.g. position:absolute img inside a container whose layout
    // height isn't measured yet). Derive height from natural aspect ratio × client width.
    targetHeight =
      targetWidth > 0 && img.naturalWidth > 0
        ? Math.round((targetWidth * img.naturalHeight) / img.naturalWidth)
        : img.naturalHeight;
  }
  const rows = calculateRows(targetWidth, targetHeight);
  const { cropX, cropY, cropWidth, cropHeight } = getVisibleCrop(
    img.naturalWidth,
    img.naturalHeight,
    targetWidth,
    targetHeight,
  );

  const samplingCanvas = document.createElement('canvas');
  samplingCanvas.width = ASCII_COLUMNS;
  samplingCanvas.height = rows;

  const ctx = samplingCanvas.getContext('2d');
  if (!ctx) return null;

  const sourceUrl = img.currentSrc || img.src;
  let samplingSource: CanvasImageSource = img;

  if (sourceUrl && !isSameOriginUrl(sourceUrl)) {
    try {
      samplingSource = await loadImage(getProxyImageUrl(sourceUrl));
    } catch {
      samplingSource = img;
    }
  }

  ctx.drawImage(
    samplingSource,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    ASCII_COLUMNS,
    rows,
  );

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, ASCII_COLUMNS, rows).data;
  } catch {
    // Cross-origin images without CORS headers cannot be sampled on canvas.
    return null;
  }

  const asciiGrid: string[][] = [];
  const brightnessGrid: number[][] = [];

  for (let row = 0; row < rows; row++) {
    const asciiRow: string[] = [];
    const brightnessRow: number[] = [];

    for (let col = 0; col < ASCII_COLUMNS; col++) {
      const i = (row * ASCII_COLUMNS + col) * 4;
      const brightness =
        (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;

      const charIndex = clampCharIndex(brightness);
      asciiRow.push(ASCII_CHARS[charIndex]);
      brightnessRow.push(charIndex);
    }

    asciiGrid.push(asciiRow);
    brightnessGrid.push(brightnessRow);
  }

  return { asciiGrid, brightnessGrid, rows };
}

function shuffleArray<T>(array: T[]) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function getCharColor(): string {
  return document.documentElement.classList.contains('dark') ? '#c8c8c8' : '#222';
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  char: string,
) {
  ctx.clearRect(col * CHAR_WIDTH, row * CHAR_HEIGHT, CHAR_WIDTH, CHAR_HEIGHT);
  ctx.fillStyle = getCharColor();
  ctx.fillText(char, col * CHAR_WIDTH, row * CHAR_HEIGHT);
}

function animateCells(
  canvas: HTMLCanvasElement,
  asciiGrid: string[][],
  brightnessGrid: number[][],
  rows: number,
  staggerDelay: number,
  onDone: () => void,
) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = ASCII_COLUMNS * CHAR_WIDTH * dpr;
  canvas.height = rows * CHAR_HEIGHT * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onDone();
    return;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `${CHAR_HEIGHT}px monospace`;
  ctx.textBaseline = 'top';

  const totalCells = ASCII_COLUMNS * rows;
  const scrambleState: Array<number | null> = new Array(totalCells).fill(null);
  let settledCount = 0;

  const cellOrder = shuffleArray(Array.from({ length: totalCells }, (_, i) => i));

  cellOrder.forEach((cellIndex, i) => {
    window.setTimeout(() => {
      const row = Math.floor(cellIndex / ASCII_COLUMNS);
      const col = cellIndex % ASCII_COLUMNS;
      const isDark = brightnessGrid[row][col] > DENSE_CHAR_INDEX;

      if (!isDark) {
        drawCharacter(ctx, col, row, asciiGrid[row][col]);
        scrambleState[cellIndex] = 0;
        settledCount++;
        if (settledCount === totalCells) onDone();
      } else {
        drawCharacter(
          ctx,
          col,
          row,
          DENSE_CHARS[Math.floor(Math.random() * DENSE_CHARS.length)],
        );
        scrambleState[cellIndex] = SCRAMBLE_COUNT;
      }
    }, staggerDelay + i * CELL_APPEAR_MS);
  });

  const scrambleTicker = window.setInterval(() => {
    let stillScrambling = false;

    for (let cellIndex = 0; cellIndex < totalCells; cellIndex++) {
      const remaining = scrambleState[cellIndex];
      if (remaining === null || remaining === 0) continue;

      stillScrambling = true;
      const row = Math.floor(cellIndex / ASCII_COLUMNS);
      const col = cellIndex % ASCII_COLUMNS;

      if (remaining === 1) {
        drawCharacter(ctx, col, row, asciiGrid[row][col]);
        scrambleState[cellIndex] = 0;
        settledCount++;
        if (settledCount === totalCells) onDone();
      } else {
        drawCharacter(
          ctx,
          col,
          row,
          DENSE_CHARS[Math.floor(Math.random() * DENSE_CHARS.length)],
        );
        scrambleState[cellIndex] = remaining - 1;
      }
    }

    if (!stillScrambling && settledCount === totalCells) {
      window.clearInterval(scrambleTicker);
    }
  }, SCRAMBLE_SPEED_MS);
}

async function startRevealEffect(img: HTMLImageElement, sequenceIndex: number) {
  if (img.dataset.asciiRevealApplied === 'true') return;

  const parent = img.parentElement;
  if (!parent) return;

  const computed = window.getComputedStyle(parent);
  if (computed.position === 'static') {
    parent.style.position = 'relative';
  }

  const ascii = await imageToAsciiGrid(img);
  if (!ascii) {
    img.dataset.asciiRevealApplied = 'true';
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'ascii-reveal-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  parent.classList.add('ascii-reveal-container');
  img.classList.add('ascii-reveal-image');
  parent.appendChild(canvas);

  const staggerDelay = Math.min(sequenceIndex, 12) * IMAGE_STAGGER_MS;

  animateCells(
    canvas,
    ascii.asciiGrid,
    ascii.brightnessGrid,
    ascii.rows,
    staggerDelay,
    () => {
      window.setTimeout(() => {
        parent.classList.add('ascii-revealed');
        img.dataset.asciiRevealApplied = 'true';
        canvas.remove();
      }, REVEAL_DELAY_MS);
    },
  );
}

function shouldProcessImage(img: HTMLImageElement) {
  if (img.dataset.asciiSkip === 'true') return false;
  if (img.dataset.asciiRevealApplied === 'true') return false;
  if (!img.isConnected) return false;
  const src = img.currentSrc || img.src || '';
  if (!src || src.startsWith('data:')) return false;
  return true;
}

function isAboutPath(pathname: string | null) {
  if (!pathname) return false;
  return /\/(about|ueber-mich)(\/|$)/i.test(pathname);
}

export default function GlobalAsciiImageReveal() {
  const pathname = usePathname();

  useEffect(() => {
    if (isAboutPath(pathname)) {
      return;
    }

    const processed = new WeakSet<HTMLImageElement>();
    let imageSequence = 0;

    const processImage = (img: HTMLImageElement) => {
      if (!shouldProcessImage(img)) return;
      if (processed.has(img)) return;
      processed.add(img);

      const run = () => {
        void startRevealEffect(img, imageSequence);
        imageSequence += 1;
      };

      if (img.complete && img.naturalWidth > 0) {
        run();
      } else {
        const onLoad = () => {
          run();
          img.removeEventListener('load', onLoad);
        };
        img.addEventListener('load', onLoad, { once: true });
      }
    };

    document.querySelectorAll('img').forEach((node) => {
      processImage(node as HTMLImageElement);
    });

    const mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;

          if (node.tagName === 'IMG') {
            processImage(node as HTMLImageElement);
            return;
          }

          node.querySelectorAll('img').forEach((img) => {
            processImage(img as HTMLImageElement);
          });
        });
      }
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      mutationObserver.disconnect();
    };
  }, [pathname]);

  return null;
}
