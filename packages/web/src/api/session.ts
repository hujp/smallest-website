import { z } from 'zod';
import { env } from '../config';

const path = (p: string) => `${env.VITE_API_ORIGIN}${p}`;

export const UserSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.url().nullable(),
});

export type User = z.infer<typeof UserSchema>;

const AuthenticatedSchema = z.object({
  authenticated: z.literal(true),
  provider: z.literal('github'),
  user: UserSchema,
});

const AnonymousSchema = z.object({
  authenticated: z.literal(false),
});

export const SessionResponseSchema = z.discriminatedUnion('authenticated', [
  AuthenticatedSchema,
  AnonymousSchema,
]);

export type SessionResponse = z.infer<typeof SessionResponseSchema>;

export async function fetchSession(signal?: AbortSignal): Promise<SessionResponse> {
  const res = await fetch(path('/auth/session'), {
    credentials: 'include',
    signal,
  });
  if (!res.ok) {
    throw new Error(`会话请求失败：HTTP ${res.status}`);
  }
  return SessionResponseSchema.parse(await res.json());
}

export function startLogin(): void {
  window.location.assign(path('/auth/login'));
}

export async function logout(): Promise<void> {
  const res = await fetch(path('/auth/logout'), {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`退出登录失败：HTTP ${res.status}`);
  }
}
