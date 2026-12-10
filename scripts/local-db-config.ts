import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

const projectDirectory = resolve(__dirname, '..');

export const testEnvironment = {
  APP_ENV: 'test',
  PGDATABASE: 'event_cms_test',
  BETTER_AUTH_URL: 'http://localhost:3210',
  BETTER_AUTH_SECRET: 'isolated-e2e-secret-at-least-32-characters',
  AUTH_GOOGLE_ID: 'isolated-e2e-client',
  AUTH_GOOGLE_SECRET: 'isolated-e2e-google-secret',
  COVER_UPLOAD_DIR: resolve(projectDirectory, '.local-media/e2e-covers'),
  EVENT_PHOTO_UPLOAD_DIR: resolve(projectDirectory, '.local-media/e2e-event-photos'),
  SCHEMA_DATABASE_URL: '',
};

function readLocalEnvironment() {
  return parseEnv(readFileSync(resolve(projectDirectory, '.env.local'), 'utf8'));
}

export function localAdminConnection() {
  const { PGDATABASE: database, PGHOST, PGPORT, PGUSER, DB_ADMIN_USER, DB_ADMIN_PASSWORD } = process.env;
  const port = Number(PGPORT);

  if (!database || (PGHOST !== 'localhost' && PGHOST !== '127.0.0.1')
    || !PGPORT || !/^\d+$/.test(PGPORT) || port < 1 || port > 65535) {
    throw new Error('Local maintenance requires a loopback PostgreSQL target');
  }
  if (!DB_ADMIN_USER || DB_ADMIN_USER === PGUSER || !DB_ADMIN_PASSWORD) {
    throw new Error('Local maintenance needs a separate DB_ADMIN_USER and DB_ADMIN_PASSWORD. Run make db-env.');
  }

  return { host: PGHOST, port, database, user: DB_ADMIN_USER, password: DB_ADMIN_PASSWORD };
}

export function configureTestEnvironment() {
  const local = readLocalEnvironment();

  if (local.PGDATABASE === testEnvironment.PGDATABASE) {
    throw new Error('PGDATABASE in .env.local is reserved for tests: ' + testEnvironment.PGDATABASE);
  }

  Object.assign(process.env, testEnvironment, {
    PGHOST: local.PGHOST ?? '',
    PGPORT: local.PGPORT ?? '',
    PGUSER: local.PGUSER ?? '',
    PGPASSWORD: local.PGPASSWORD ?? '',
    DB_ADMIN_USER: local.DB_ADMIN_USER ?? '',
    DB_ADMIN_PASSWORD: local.DB_ADMIN_PASSWORD ?? '',
  });
  localAdminConnection();
}
