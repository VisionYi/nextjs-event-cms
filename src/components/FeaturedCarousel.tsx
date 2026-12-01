import type { ReactNode } from 'react';
import { Carousel, CarouselContent, CarouselControls, CarouselItem } from './ui/carousel';

export default function FeaturedCarousel({ label, slides }: {
  label: string;
  slides: { key: string; card: ReactNode }[];
}) {
  if (slides.length === 0) return null;
  if (slides.length === 1) return <section aria-label={label}>{slides[0].card}</section>;

  return (
    <Carousel aria-label={label}>
      <CarouselContent>
        {slides.map(({ key, card }, index) => (
          <CarouselItem key={key} aria-label={`第 ${index + 1} 張，共 ${slides.length} 張`}>
            {card}
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselControls />
    </Carousel>
  );
}
