import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import type { ApiConfig } from '../config';

const config: ApiConfig = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret-not-real',
  OAUTH_REDIRECT_URI: 'http://localhost:5173/auth/callback',
  WEB_ORIGIN: 'http://localhost:5173',
  API_PORT: 8787,
  SESSION_SECRET: 'test-secret-with-at-least-32-characters!!',
  COOKIE_SAME_SITE: 'Lax',
  COOKIE_SECURE: false,
};

const app = createApp(config);

function firstCookie(res: Response, name: string): string {
  const cookie = res.headers.getSetCookie().find((item) => item.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Missing cookie: ${name}`);
  return cookie.split(';')[0] ?? '';
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OAuth routes', () => {
  it('redirects /auth/login to GitHub and sets an HttpOnly state cookie', async () => {
    const res = await app.request('/auth/login');
    const location = new URL(res.headers.get('location') ?? '');

    expect(res.status).toBe(302);
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe(config.GITHUB_CLIENT_ID);
    expect(location.searchParams.get('redirect_uri')).toBe(config.OAUTH_REDIRECT_URI);
    expect(location.searchParams.get('state')).toBeTruthy();

    const stateCookie = res.headers.getSetCookie().find((c) => c.startsWith('oauth_state='));
    expect(stateCookie).toContain('HttpOnly');
    expect(stateCookie).toContain('SameSite=Lax');
  });

  it('rejects a callback with mismatched state', async () => {
    const res = await app.request('/auth/callback?code=abc&state=forged', {
      headers: { Cookie: 'oauth_state=expected' },
    });
    expect(res.status).toBe(400);
    await expect(res.text()).resolves.toBe('Invalid OAuth state');
  });

  it('completes the authorization code flow and returns a session via /auth/session', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: 'gho_test_token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 42,
          login: 'hujp',
          name: 'Hu',
          avatar_url: '',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const loginRes = await app.request('/auth/login');
    const state = new URL(loginRes.headers.get('location') ?? '').searchParams.get('state') ?? '';
    const stateCookie = firstCookie(loginRes, 'oauth_state');

    const callbackRes = await app.request(
      `/auth/callback?code=abc&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: stateCookie } },
    );
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get('location')).toBe('http://localhost:5173/logged-in');

    const sessionCookie = callbackRes.headers.getSetCookie().find((c) => c.startsWith('session='));
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const sessionRes = await app.request('/auth/session', {
      headers: { Cookie: firstCookie(callbackRes, 'session') },
    });
    await expect(sessionRes.json()).resolves.toEqual({
      authenticated: true,
      provider: 'github',
      user: { id: 42, login: 'hujp', name: 'Hu', avatarUrl: null },
    });

    const logoutRes = await app.request('/auth/logout', {
      method: 'POST',
      headers: { Cookie: firstCookie(callbackRes, 'session') },
    });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.getSetCookie().some((c) => c.startsWith('session=;'))).toBe(true);
  });

  it('returns anonymous when there is no session cookie', async () => {
    const res = await app.request('/auth/session');
    await expect(res.json()).resolves.toEqual({ authenticated: false });
  });
});
