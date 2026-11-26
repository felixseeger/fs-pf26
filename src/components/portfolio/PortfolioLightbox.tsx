'use client';

import Lightbox from 'yet-another-react-lightbox';
import Video from 'yet-another-react-lightbox/plugins/video';
import 'yet-another-react-lightbox/styles.css';
import type { Slide } from 'yet-another-react-lightbox';

interface PortfolioLightboxProps {
  open: boolean;
  close: () => void;
  index: number;
  slides: Slide[];
  onView: (index: number) => void;
}

export default function PortfolioLightbox({
  open,
  close,
  index,
  slides,
  onView,
}: PortfolioLightboxProps) {
  return (
    <Lightbox
      open={open}
      close={close}
      index={index}
      slides={slides}
      plugins={[Video]}
      on={{
        view: ({ index: nextIndex }) => onView(nextIndex),
      }}
    />
  );
}
