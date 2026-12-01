import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const secret = () => randomBytes(24).toString('hex');
const app = secret();

try {
  writeFileSync(
    '.env',
    `DB_OWNER_PASSWORD=${secret()}\nDB_APP_PASSWORD=${app}\nPGHOST=127.0.0.1\nPGPORT=5444\nPGDATABASE=event_cms_dev\nPGUSER=memoir_app\nPGPASSWORD=${app}\n`,
    { flag: 'wx', mode: 0o600 },
  );
  console.log('Created local .env');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Existing .env preserved');
}
