import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { cookieOptions, type ApiConfig } from './config';
import { buildAuthorizeUrl, exchangeCodeForToken, fetchGithubUser } from './oauth';
import {
  createSessionToken,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  STATE_COOKIE,
  STATE_TTL_SECONDS,
  verifySessionToken,
} from './session';

const CallbackQuerySchema = z.union([
  z.object({ code: z.string().min(1), state: z.string().min(1) }),
  z.object({ error: z.string().min(1), error_description: z.string().optional() }),
]);

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createApp(config: ApiConfig) {
  const app = new Hono();
  const cookies = cookieOptions(config);

  app.get('/health', (c) => c.json({ ok: true }));

  app.get('/auth/login', (c) => {
    const state = randomBytes(24).toString('base64url');
    setCookie(c, STATE_COOKIE, state, { ...cookies, maxAge: STATE_TTL_SECONDS });
    return c.redirect(
      buildAuthorizeUrl({
        clientId: config.GITHUB_CLIENT_ID,
        redirectUri: config.OAUTH_REDIRECT_URI,
        state,
      }),
      302,
    );
  });

  app.get('/auth/callback', zValidator('query', CallbackQuerySchema), async (c) => {
    const query = c.req.valid('query');
    const expectedState = getCookie(c, STATE_COOKIE);
    deleteCookie(c, STATE_COOKIE, { path: '/' });

    if ('error' in query) {
      return c.text(`GitHub OAuth denied: ${query.error_description ?? query.error}`, 400);
    }
    if (!expectedState || !safeEqual(query.state, expectedState)) {
      return c.text('Invalid OAuth state', 400);
    }

    try {
      const accessToken = await exchangeCodeForToken(query.code, {
        clientId: config.GITHUB_CLIENT_ID,
        clientSecret: config.GITHUB_CLIENT_SECRET,
        redirectUri: config.OAUTH_REDIRECT_URI,
      });
      const user = await fetchGithubUser(accessToken);
      const token = createSessionToken(user, config.SESSION_SECRET);
      setCookie(c, SESSION_COOKIE, token, { ...cookies, maxAge: SESSION_TTL_SECONDS });
      return c.redirect(`${config.WEB_ORIGIN}/logged-in`, 302);
    } catch (err) {
      return c.text(err instanceof Error ? err.message : 'OAuth failed', 502);
    }
  });

  app.get('/auth/session', (c) => {
    const payload = verifySessionToken(getCookie(c, SESSION_COOKIE), config.SESSION_SECRET);
    if (!payload) {
      return c.json({ authenticated: false });
    }
    return c.json({ authenticated: true, provider: payload.provider, user: payload.user });
  });

  app.post('/auth/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  return app;
}
