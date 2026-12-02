import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { guardDevWrite } from '../local-write-guard';

const token = randomBytes(32).toString('hex');

process.env.LOCAL_API_TOKEN = token;
process.env.ENABLE_LOCAL_API_WRITES = 'true';
process.env.PGHOST = 'postgres';
process.env.PGPORT = '5432';
process.env.PGDATABASE = 'event_api_test';
const request = (auth?: string) =>
  new Request('http://localhost/api/events', {
    method: 'POST',
    headers: auth ? { authorization: auth } : {},
  });

assert.equal(guardDevWrite(request(`Bearer ${token}`)), null);
assert.equal(guardDevWrite(request())?.status, 401);
assert.equal(guardDevWrite(request(token))?.status, 401);
assert.equal(guardDevWrite(request('Bearer wrong'))?.status, 401);
process.env.ENABLE_LOCAL_API_WRITES = 'false';
assert.equal(guardDevWrite(request(`Bearer ${token}`))?.status, 403);
process.env.ENABLE_LOCAL_API_WRITES = 'true';
process.env.PGDATABASE = 'production';
assert.equal(guardDevWrite(request(`Bearer ${token}`))?.status, 403);
process.env.PGDATABASE = 'event_api';
process.env.PGHOST = 'remote.example';
assert.equal(guardDevWrite(request(`Bearer ${token}`))?.status, 403);
console.log('P4 local write guard passed: opt-in, bearer, database and host restrictions');
