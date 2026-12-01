export function publishedOnly<T extends { published: boolean }>(events: readonly T[]): T[] {
  return events.filter((event) => event.published);
}
