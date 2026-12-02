import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const secret = () => randomBytes(24).toString('hex');
const app = secret();

try {
  writeFileSync(
    '.env',
    `DB_OWNER_PASSWORD=${secret()}\nDB_APP_PASSWORD=${app}\nPGHOST=127.0.0.1\nPGPORT=5445\nPGDATABASE=event_api\nPGUSER=event_api_app\nPGPASSWORD=${app}\nENABLE_LOCAL_API_WRITES=false\nLOCAL_API_TOKEN=${randomBytes(32).toString('hex')}\n`,
    { flag: 'wx', mode: 0o600 },
  );
  console.log('Created local .env');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Existing .env preserved');
}
