export const activityPeriods = { '1': '近 1 個月的活動', '3': '近 3 個月的活動', '6': '近 6 個月的活動' } as const;

export type ActivityPeriod = keyof typeof activityPeriods;

export const emptyActivityFilters = { query: '', category: '', published: '', featured: false, period: '' as ActivityPeriod | '' };

export type ActivityFilters = typeof emptyActivityFilters;

export function readActivityFilters(raw: Record<string, unknown>, admin: boolean): ActivityFilters {
  const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 200) : '';

  return {
    query: text(raw.query),
    category: admin ? '' : text(raw.category),
    published: admin && (raw.published === 'true' || raw.published === 'false') ? raw.published : '',
    featured: raw.featured === true,
    period: !admin && (raw.period === '1' || raw.period === '3' || raw.period === '6') ? raw.period : '',
  };
}
