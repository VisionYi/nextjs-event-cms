import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertPortFree, readPort } from './check-port.mjs';

try {
  const args = process.argv.slice(2);
  const rest = [];
  let port = readPort();

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' || args[i] === '-p') port = readPort(args[++i] ?? '');
    else if (args[i].startsWith('--port=')) port = readPort(args[i].slice(7));
    else if (args[i] === '--hostname' || args[i] === '-H' || args[i].startsWith('--hostname=')) throw new Error('本機網站固定使用 IPv6 ::1；不另外設定 hostname。');
    else rest.push(args[i]);
  }
  await assertPortFree(port);
  console.log(`啟動 IPv6 網站：http://localhost:${port}（::1）`);
  const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)), 'dev', '--hostname', '::1', '--port', String(port), ...rest], { stdio: 'inherit', env: process.env });

  process.on('SIGINT', () => child.kill('SIGINT'));
  process.on('SIGTERM', () => child.kill('SIGTERM'));
  child.on('error', () => { console.error('開發網站啟動失敗。'); process.exitCode = 1; });
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 130 : 1)));
} catch (error) { console.error(error.message); process.exitCode = 1; }
