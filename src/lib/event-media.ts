// null clears the video. undefined means the link is invalid.
export function parseYouTubeId(input: string): string | null | undefined {
  const value = input.trim();

  if (!value) return null;
  if (!/^https:\/\//i.test(value) || /[\\\s]/.test(value)) return undefined;
  const url = URL.parse(value);

  if (!url || url.username || url.password || url.port) return undefined;
  const { hostname, pathname, searchParams } = url;
  let id: string | null | undefined;

  if (hostname === 'youtu.be') {
    id = pathname.match(/^\/([^/]+)\/?$/)?.[1];
  } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(hostname)) {
    if (pathname === '/watch' && searchParams.getAll('v').length === 1) {
      id = searchParams.get('v');
    } else {
      id = pathname.match(/^\/shorts\/([^/]+)\/?$/)?.[1];
    }
  }

  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}

export function sortTimeline<T extends { time: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.time.localeCompare(b.time));
}
