import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const SESSION_COOKIE = 'session';
export const STATE_COOKIE = 'oauth_state';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
export const STATE_TTL_SECONDS = 60 * 10;

const GithubAvatarSchema = z
  .union([z.url(), z.literal(''), z.null()])
  .transform((value) => (value ? value : null));

export const GithubUserSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullable(),
  avatar_url: GithubAvatarSchema,
});

export type GithubUser = z.infer<typeof GithubUserSchema>;

export const SessionPayloadSchema = z.object({
  provider: z.literal('github'),
  user: z.object({
    id: z.number(),
    login: z.string(),
    name: z.string().nullable(),
    avatarUrl: z.url().nullable(),
  }),
  exp: z.number(),
});

export type SessionPayload = z.infer<typeof SessionPayloadSchema>;

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function createSessionToken(user: GithubUser, secret: string): string {
  const payload: SessionPayload = {
    provider: 'github',
    user: {
      id: user.id,
      login: user.login,
      name: user.name,
      avatarUrl: user.avatar_url,
    },
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
): SessionPayload | null {
  if (!token) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expected = sign(body, secret);
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
    return null;
  }

  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const parsed = SessionPayloadSchema.safeParse(json);
  if (!parsed.success) return null;
  if (parsed.data.exp <= Math.floor(Date.now() / 1000)) return null;
  return parsed.data;
}
