import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

if ((!process.env.APP_ENV || process.env.APP_ENV === 'local') && existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}

mkdirSync('.next/standalone/.next', { recursive: true });
cpSync('.next/static', '.next/standalone/.next/static', { recursive: true });
cpSync('public', '.next/standalone/public', { recursive: true });
const server = spawn(process.execPath, ['.next/standalone/server.js'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    COVER_UPLOAD_DIR: resolve(process.env.COVER_UPLOAD_DIR || '.local-media/covers'),
    EVENT_PHOTO_UPLOAD_DIR: resolve(process.env.EVENT_PHOTO_UPLOAD_DIR || '.local-media/event-photos'),
  },
});

process.on('SIGTERM', () => server.kill('SIGTERM'));
process.on('SIGINT', () => server.kill('SIGINT'));
server.on('exit', (code) => process.exit(code ?? 0));
