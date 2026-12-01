import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function readPort(value = process.env.PORT ?? '3000') {
  if (!/^\d+$/.test(String(value)) || Number(value) < 1 || Number(value) > 65535) throw new Error('PORT 必須是 1～65535 的整數。');

  return Number(value);
}

async function probe(host, port) {
  const server = createServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host, port, ipv6Only: host === '::', exclusive: true }, resolve);
  });
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

export async function assertPortFree(port) {
  const listeners = spawnSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
  const occupied = () => new Error(`Port ${port} 已被占用（同時檢查 IPv4／IPv6）。請先停止占用服務，不會自動換埠。\n${listeners.stdout?.trim() || '請檢查正在執行的網站或 Docker 容器。'}`);

  // OS listener inventory catches wildcard/specific-address sockets that macOS permits to coexist.
  if (listeners.status === 0 && listeners.stdout?.trim()) throw occupied();
  const results = await Promise.allSettled(['127.0.0.1', '::1'].map(host => probe(host, port)));
  const failures = results.filter(result => result.status === 'rejected');

  if (!failures.length) return;
  if (failures.some(result => result.reason?.code === 'EADDRINUSE')) throw occupied();
  throw new Error(`無法檢查 port ${port}，IPv6 需可使用。`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await assertPortFree(readPort()); console.log('Port 檢查通過（IPv4／IPv6）'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
