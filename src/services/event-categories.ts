import 'server-only';
import { getPool } from '@/prisma/db';

export async function listEventCategoryNames() {
  const { rows } = await getPool().query<{ name: string }>('SELECT name FROM event_categories ORDER BY name, id');

  return rows.map(({ name }) => name);
}
