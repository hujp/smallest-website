import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSessionToken,
  GithubUserSchema,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from '../session';

const secret = 'test-secret-with-at-least-32-characters!!';
const user = GithubUserSchema.parse({
  id: 42,
  login: 'hujp',
  name: null,
  avatar_url: '',
});

afterEach(() => {
  vi.useRealTimers();
});

describe('session tokens', () => {
  it('creates and verifies a signed session token', () => {
    const token = createSessionToken(user, secret);
    const payload = verifySessionToken(token, secret);

    expect(payload?.provider).toBe('github');
    expect(payload?.user).toEqual({
      id: 42,
      login: 'hujp',
      name: null,
      avatarUrl: null,
    });
  });

  it('rejects a tampered token', () => {
    const token = createSessionToken(user, secret);
    const [, signature] = token.split('.');
    expect(verifySessionToken(`${token.slice(0, -1)}${signature}`, secret)).toBeNull();
  });

  it('rejects an expired token', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const token = createSessionToken(user, secret);

    vi.advanceTimersByTime(SESSION_TTL_SECONDS * 1000 + 1000);
    expect(verifySessionToken(token, secret)).toBeNull();
  });
});
