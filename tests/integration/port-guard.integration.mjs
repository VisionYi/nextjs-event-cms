import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { assertPortFree, readPort } from '../../scripts/check-port.mjs';

for (const host of ['127.0.0.1', '::1']) test(`拒絕已存在的 ${host} listener`, async () => {
  const server = createServer();

  await new Promise((resolve, reject) => { server.once('error', reject); server.listen({ host, port: 0 }, resolve); });
  const port = server.address().port;

  try { await assert.rejects(assertPortFree(port), /已被占用/); }
  finally { await new Promise(resolve => server.close(resolve)); }
  await assertPortFree(port);
});
test('驗證埠號，不自動換埠', () => {
  assert.equal(readPort('3000'), 3000);
  for (const value of ['0', '65536', 'abc', '', '3000x']) assert.throws(() => readPort(value));
});
