import { ROLES } from '@/lib/constants';
import { describe, expect, it } from 'vitest';
import { assertLocalMemberTarget, hasRole, normalizeEmail, parseMemberGroups, profileSetupPath, safeReturnPath } from './member-policy';

describe('member creation and policy', () => {
  it('normalizes emails without merging Gmail aliases', () => {
    expect(normalizeEmail(' A.B+tag@gmail.com ')).toBe('a.b+tag@gmail.com');
    expect(() => normalizeEmail('bad')).toThrow();
  });
  it('deduplicates within a role and rejects cross-role conflicts', () => {
    expect(parseMemberGroups({ SUPER_ADMIN: ' A@example.test,a@example.test', ADMIN: '', MEMBER: '' })).toHaveLength(1);
    expect(() => parseMemberGroups({ SUPER_ADMIN: 'a@example.test', ADMIN: 'A@example.test', MEMBER: '' })).toThrow();
    expect(parseMemberGroups({ SUPER_ADMIN: '', ADMIN: '', MEMBER: '' })).toEqual([]);
  });
  it('implements the complete role matrix', () => {
    const roles = Object.values(ROLES);

    expect(roles).toEqual(['SUPER_ADMIN', 'ADMIN', 'MEMBER']);

    for (const [i, actual] of roles.entries()) for (const [j, required] of roles.entries()) expect(hasRole(actual, required)).toBe(i <= j);
    expect(hasRole('forged', ROLES.member)).toBe(false);
  });
  it('rejects unexpected database targets before connecting', () => {
    const target = { APP_ENV: 'local', PGHOST: '127.0.0.1', PGPORT: '5444', PGDATABASE: 'event_cms_dev' };

    expect(() => assertLocalMemberTarget(target)).not.toThrow();
    for (const bad of [{ PGDATABASE: 'event_cms_test' }, { PGHOST: 'remote' }, { APP_ENV: 'test' }]) expect(() => assertLocalMemberTarget({ ...target, ...bad })).toThrow();
  });
  it('only accepts local return paths', () => {
    for (const invalid of ['//evil.test', 'https://evil.test', '/\\evil.test', '/login', '/api/auth/sign-out']) expect(safeReturnPath(invalid)).toBe('/');
    expect(safeReturnPath('/events/forest?year=2026')).toBe('/events/forest?year=2026');
    expect(safeReturnPath('/.//other.example')).toBe('/');
    expect(safeReturnPath('/member/profile?setup=1&returnTo=%2F')).toBe('/');
    expect(profileSetupPath('/events/forest#comments')).toBe('/member/profile?setup=1&returnTo=%2Fevents%2Fforest%23comments');
  });
});
