export const ADMIN_PAGE_SIZE = 20;

export type ListCursor = { value: string; id: string };

export type ListPage<T> = { rows: T[]; next: ListCursor | null };
