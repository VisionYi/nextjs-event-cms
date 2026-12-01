import 'server-only';
import { ACTION_CODES } from '@/lib/constants';
import { betterAuth } from 'better-auth';
import { google } from 'better-auth/social-providers';
import { APIError } from 'better-auth/api';
import { getPool, getDb } from '@/prisma/db';
import { findMember } from '@/services/members';

const denied = () => new APIError(ACTION_CODES.forbidden, { message: '此 Google 帳號尚未開放登入或已停用。' });

function createAuth() {
  const { AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;

  if (!AUTH_GOOGLE_ID || !AUTH_GOOGLE_SECRET || !BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32 || !BETTER_AUTH_URL) throw new Error('Authentication configuration missing');
  const origin = new URL(BETTER_AUTH_URL);

  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))) throw new Error('Authentication origin invalid');
  const provider = google({ clientId: AUTH_GOOGLE_ID, clientSecret: AUTH_GOOGLE_SECRET });

  return betterAuth({
    onAPIError: { errorURL: '/login' },
    appName: '天堂體系活動回憶錄', baseURL: origin.origin, secret: BETTER_AUTH_SECRET,
    database: getPool(), trustedOrigins: [origin.origin],
    emailAndPassword: { enabled: false },
    user: { modelName: 'auth_users', fields: { emailVerified: 'email_verified', createdAt: 'created_at', updatedAt: 'updated_at' } },
    session: { modelName: 'auth_sessions', fields: { userId: 'user_id', expiresAt: 'expires_at', createdAt: 'created_at', updatedAt: 'updated_at', ipAddress: 'ip_address', userAgent: 'user_agent' }, expiresIn: 604800, disableSessionRefresh: true, cookieCache: { enabled: false } },
    account: { modelName: 'auth_accounts', fields: { accountId: 'account_id', providerId: 'provider_id', userId: 'user_id', accessToken: 'access_token', refreshToken: 'refresh_token', idToken: 'id_token', accessTokenExpiresAt: 'access_token_expires_at', refreshTokenExpiresAt: 'refresh_token_expires_at', createdAt: 'created_at', updatedAt: 'updated_at' }, encryptOAuthTokens: true, accountLinking: { enabled: false } },
    verification: { modelName: 'auth_verifications', fields: { expiresAt: 'expires_at', createdAt: 'created_at', updatedAt: 'updated_at' } },
    socialProviders: { google: {
      clientId: AUTH_GOOGLE_ID, clientSecret: AUTH_GOOGLE_SECRET, disableIdTokenSignIn: true, overrideUserInfoOnSignIn: true, prompt: 'select_account', scope: ['openid', 'email', 'profile'],
      async getUserInfo(tokens) {
        const profile = await provider.getUserInfo(tokens);

        if (!profile?.user.email || profile.user.emailVerified !== true) throw denied();
        const member = await findMember(profile.user.email);

        if (!member?.active) throw denied();
        if (member.userId) {
          const account = await getDb().orm.public.AuthAccounts.where({ userId: member.userId, providerId: 'google' }).first();

          if (!account || account.accountId !== profile.data.sub) throw denied();
        }

        return { ...profile, user: { ...profile.user, email: member.email } };
      },
    } },
    databaseHooks: {
      user: { create: { before: async (user) => {
        const member = await findMember(user.email);

        if (!member?.active || !user.emailVerified || member.userId) throw denied();
      } } },
      account: { create: { before: async (account) => { if (account.providerId !== 'google' || account.password) throw denied(); } } },
      session: { create: { before: async (session) => {
        await getDb().transaction(async (tx) => {
          const user = await tx.orm.public.AuthUsers.where({ id: session.userId }).first();

          if (!user?.emailVerified) throw denied();
          const account = await tx.orm.public.AuthAccounts.where({ userId: user.id, providerId: 'google' }).first();

          if (!account) throw denied();
          const member = await tx.orm.public.Members.where({ email: user.email }).forUpdate().first();

          if (!member?.active || (member.userId && member.userId !== user.id)) throw denied();
          if (!member.userId) await tx.orm.public.Members.where({ id: member.id }).update({ userId: user.id, updatedAt: new Date() });
        });
      } } },
    },
    rateLimit: { enabled: true, window: 60, max: 100, customRules: { '/sign-in/social': { window: 60, max: 10 }, '/callback/google': false } },
    advanced: { useSecureCookies: origin.protocol === 'https:', defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' } },
    telemetry: { enabled: false },
    logger: { level: 'error', log: () => console.error('Authentication request failed') },
  });
}

const authGlobal = globalThis as typeof globalThis & { memoirAuth?: ReturnType<typeof createAuth> };

export function getAuth() { return authGlobal.memoirAuth ??= createAuth(); }
