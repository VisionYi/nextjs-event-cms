import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { assertPortFree, readPort } from './check-port.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
try { await assertPortFree(readPort()); } catch (error) { console.error(error.message); process.exit(1); }

mkdirSync('.next/standalone/.next', { recursive: true });
cpSync('.next/static', '.next/standalone/.next/static', { recursive: true });
cpSync('public', '.next/standalone/public', { recursive: true });
const server = spawn(process.execPath, ['.next/standalone/server.js'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    HOSTNAME: '::1',
    COVER_UPLOAD_DIR: resolve(process.env.COVER_UPLOAD_DIR || '.local-media/covers'),
    EVENT_PHOTO_UPLOAD_DIR: resolve(process.env.EVENT_PHOTO_UPLOAD_DIR || '.local-media/event-photos'),
    PORT: String(readPort()),
  },
});

process.on('SIGTERM', () => server.kill('SIGTERM'));
process.on('SIGINT', () => server.kill('SIGINT'));
server.on('exit', (code) => process.exit(code ?? 0));
