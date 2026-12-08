import 'server-only';
import { getDb } from '@/prisma/db';

export async function listEventCategoryNames() {
  const rows = await getDb().orm.public.EventCategories.select('name').orderBy([(c) => c.name.asc(), (c) => c.id.asc()]).all();

  return rows.map(({ name }) => name);
}
