import { z } from 'zod';
import { GithubUserSchema } from './session';

const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
});

export interface OAuthClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function buildAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', 'read:user');
  url.searchParams.set('state', params.state);
  return url.toString();
}

export async function exchangeCodeForToken(
  code: string,
  config: OAuthClientConfig,
): Promise<string> {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'smallest-website',
    },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
    }),
  });
  if (!res.ok) {
    throw new Error(`GitHub token exchange failed: HTTP ${res.status}`);
  }
  const parsed = TokenResponseSchema.safeParse(await res.json());
  if (!parsed.success) {
    throw new Error('GitHub token response is invalid');
  }
  return parsed.data.access_token;
}

export async function fetchGithubUser(
  accessToken: string,
): Promise<z.infer<typeof GithubUserSchema>> {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'smallest-website',
    },
  });
  if (!res.ok) {
    throw new Error(`GitHub user fetch failed: HTTP ${res.status}`);
  }
  return GithubUserSchema.parse(await res.json());
}
