'use client';

import { createContext, useContext, useEffect, useState, type ComponentProps } from 'react';
import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

type CarouselContextValue = {
  viewportRef: UseEmblaCarouselType[0];
  api: UseEmblaCarouselType[1];
  canScrollPrev: boolean;
  canScrollNext: boolean;
};

const CarouselContext = createContext<CarouselContextValue | null>(null);

function useCarousel() {
  const carousel = useContext(CarouselContext);

  if (!carousel) throw new Error('Carousel children must be inside a Carousel');

  return carousel;
}

// shadcn/ui Carousel (Radix), adapted for our Button and horizontal layouts.
export function Carousel({ children, className, ...props }: ComponentProps<'div'>) {
  const [viewportRef, api] = useEmblaCarousel({ align: 'start' });
  const [{ canScrollPrev, canScrollNext }, setControls] = useState({ canScrollPrev: false, canScrollNext: false });

  useEffect(() => {
    if (!api) return;

    function update(embla: NonNullable<UseEmblaCarouselType[1]>) {
      setControls({ canScrollPrev: embla.canScrollPrev(), canScrollNext: embla.canScrollNext() });
    }

    api.on('select', update).on('reInit', update);
    update(api);

    return () => { api.off('select', update).off('reInit', update); };
  }, [api]);

  return (
    <CarouselContext.Provider value={{ viewportRef, api, canScrollPrev, canScrollNext }}>
      <div {...props} className={cn('relative', className)} role="region" aria-roledescription="輪播"
        tabIndex={0} data-slot="carousel"
        onKeyDownCapture={(event) => {
          if (!api || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            api.scrollPrev();
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            api.scrollNext();
          }
        }}>
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

export function CarouselContent({ className, ...props }: ComponentProps<'div'>) {
  const { viewportRef } = useCarousel();

  return (
    <div ref={viewportRef} className="overflow-hidden" data-slot="carousel-content">
      <div {...props} className={cn('flex touch-pan-y', className)} />
    </div>
  );
}

export function CarouselItem({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('min-w-0 shrink-0 grow-0 basis-full', className)}
    role="group" aria-roledescription="投影片" data-slot="carousel-item" />;
}

export function CarouselControls() {
  const { api, canScrollPrev, canScrollNext } = useCarousel();

  return (
    <div className="home-carousel-controls">
      <Button type="button" variant="outline" size="icon" rounded aria-label="上一張" disabled={!canScrollPrev} onClick={() => api?.scrollPrev()}>
        <ArrowLeft size={18} aria-hidden="true" />
      </Button>
      <Button type="button" variant="outline" size="icon" rounded aria-label="下一張" disabled={!canScrollNext} onClick={() => api?.scrollNext()}>
        <ArrowRight size={18} aria-hidden="true" />
      </Button>
    </div>
  );
}
