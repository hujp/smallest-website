import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { useAuthStore } from '../store/authStore';

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.setState({ status: 'idle', session: null, error: null });
});

describe('App', () => {
  it('renders the home page with a GitHub login button', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'smallest-website' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '使用 GitHub 登录' })).toBeInTheDocument();
  });

  it('displays the logged-in user from the store', async () => {
    const session = {
      authenticated: true,
      provider: 'github',
      user: { id: 42, login: 'hujp', name: null, avatarUrl: null },
    } as const;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => session }));

    render(
      <MemoryRouter initialEntries={['/logged-in']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText('已登录 ✅')).toBeInTheDocument();
    expect(screen.getByText('用户名：hujp')).toBeInTheDocument();
  });
});
