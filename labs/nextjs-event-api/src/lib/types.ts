export type ImageAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
  position?: string;
};

export type Photo = ImageAsset & { id: string; category: string };

export type EventSummary = {
  id: string;
  slug: string;
  code: string;
  title: string;
  date: string;
  category: string;
  location: string;
  excerpt: string;
  cover: ImageAsset;
};

export type Article = {
  title: string;
  author: string;
  bodyHtml: string;
};

export type EventContent = {
  article: Article;
  timeline: { time: string; title: string; description: string }[];
  location: { title: string; address: string; reminder: string };
  video: { image: ImageAsset; description: string; youtubeId?: string };
};

export type ReadonlyComment = {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  likes: number;
};

export type EventDetail = EventSummary & {
  startTime: string;
  endTime: string;
  participantCount: number;
  story: string;
  photos: Photo[];
  content: EventContent;
};

export type EventFilters = {
  query: string;
  year: string;
  category: string;
  sort: 'newest' | 'oldest';
};
