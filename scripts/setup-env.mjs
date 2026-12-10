import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const secret = () => randomBytes(24).toString('hex');
const localPath = '.env.local';

if (!existsSync(localPath)) {
  const template = readFileSync('.env.example', 'utf8');
  const local = template.replace(/^(DB_ADMIN_PASSWORD|PGPASSWORD)=$/gm, (_, key) => key + '=' + secret());

  writeFileSync(localPath, local, { flag: 'wx', mode: 0o600 });
}
