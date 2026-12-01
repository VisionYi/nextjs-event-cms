import { ROLES, ROLE_NAMES, MEMBER_ADD_STATUS } from '../src/lib/constants';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { assertLocalMemberTarget, parseMemberGroups } from '../src/lib/member-policy';
import { addMembers } from '../src/services/members';
import { getPool } from '../src/prisma/db';

async function seedWhiteList() {
  const emailGroups = {
    [ROLES.superAdmin]: process.env.SEED_SUPER_ADMIN_EMAIL?.trim() ?? '',
    [ROLES.admin]: '',
    [ROLES.member]: process.env.SEED_MEMBER_EMAIL?.trim() ?? '',
  };

  if (Object.values(emailGroups).some((input) => input.includes(','))) {
    throw new Error('每個預設角色請填一個 email');
  }
  const members = parseMemberGroups(emailGroups);

  if (!members.length) return;
  try {
    const results = await addMembers(members);

    console.log(`預設白名單已核對 ${results.length} 筆。`);
  } finally {
    await getPool().end();
  }
}

async function main() {
  assertLocalMemberTarget(process.env);
  if (process.argv.includes('--seed')) return seedWhiteList();
  const reader = createInterface({ input: stdin, output: stdout });
  const lines = reader[Symbol.asyncIterator]();
  let connected = false;
  let interrupted = false;

  reader.on('SIGINT', () => { interrupted = true; process.exitCode = 130; reader.close(); });

  async function ask(prompt: string) {
    stdout.write(prompt);
    const answer = await lines.next();

    if (answer.done || interrupted) throw new Error('Input cancelled');

    return answer.value;
  }

  try {
    const emails = await ask('白名單 email（逗號分隔，Enter 跳過）：');

    if (!emails.trim()) {
      console.log('沒有新增項目。');

      return;
    }
    const roles = [ROLES.superAdmin, ROLES.admin, ROLES.member] as const;
    const selection = (await ask(`整批角色（${roles.map((role, index) => `${index + 1}=${ROLE_NAMES[role]}`).join('、')}，選定即新增）：`)).trim();
    const role = roles.find((value, index) => selection === String(index + 1) || selection.toUpperCase() === value);

    if (!role) throw new Error('無效的角色');
    const groups = { [ROLES.superAdmin]: '', [ROLES.admin]: '', [ROLES.member]: '', [role]: emails };
    const values = parseMemberGroups(groups);

    connected = true;
    const results = await addMembers(values);

    for (const row of results) console.log(`${row.status === MEMBER_ADD_STATUS.created ? '新增' : '已存在，保留原設定'}：${row.email} (${row.role})`);
  } finally {
    reader.close();
    if (connected) await getPool().end();
  }
}

main().catch(() => { console.error('會員新增未完成；請檢查本機資料庫與輸入。'); process.exitCode = process.exitCode || 1; });
