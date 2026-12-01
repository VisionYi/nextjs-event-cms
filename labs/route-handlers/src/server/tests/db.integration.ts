import assert from 'node:assert/strict';
import { getPool } from '../db/pool';
import { getEvent, getEvents } from '../events/repository';

async function main() {
  assert.equal(process.env.PGDATABASE, 'event_api_test');
  assert.equal(process.env.PGHOST, 'postgres');
  assert.equal(process.env.PGPORT, '5432');
  const pool = getPool();

  try {
    assert.equal((await getEvents()).length, 2);
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    assert.equal(await getEvent('craft'), null);
    assert.equal(await getEvent('not-real'), null);
    await assert.rejects(pool.query('UPDATE events SET published=false'), { code: '42501' });
    console.log('PASS: published queries, draft filtering, readonly runtime grants');
  } finally {
    await pool.end();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
