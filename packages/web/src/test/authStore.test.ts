import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../store/authStore';

const validSession = {
  authenticated: true,
  provider: 'github',
  user: {
    id: 1,
    login: 'hujp',
    name: 'Hu',
    avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
  },
} as const;

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.setState({ status: 'idle', session: null, error: null });
});

describe('useAuthStore.loadSession', () => {
  it('sets authenticated state from a valid /auth/session response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => validSession }));

    await useAuthStore.getState().loadSession();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().session).toEqual(validSession);
  });

  it('sets anonymous state when not logged in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ authenticated: false }) }),
    );

    await useAuthStore.getState().loadSession();

    expect(useAuthStore.getState().status).toBe('anonymous');
  });

  it('sets error state when the response fails zod validation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ authenticated: true }) }),
    );

    await useAuthStore.getState().loadSession();

    expect(useAuthStore.getState().status).toBe('error');
    expect(useAuthStore.getState().error).toBeTruthy();
  });
});
