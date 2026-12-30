import { create } from 'zustand';
import { fetchSession, type SessionResponse } from '../api/session';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'anonymous' | 'error';

interface AuthState {
  status: AuthStatus;
  session: SessionResponse | null;
  error: string | null;
  loadSession: (signal?: AbortSignal) => Promise<void>;
  setSession: (session: SessionResponse) => void;
  clearSession: () => void;
}

function statusOf(session: SessionResponse): AuthStatus {
  return session.authenticated ? 'authenticated' : 'anonymous';
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'idle',
  session: null,
  error: null,
  async loadSession(signal) {
    set({ status: 'loading', error: null });
    try {
      const session = await fetchSession(signal);
      set({ session, status: statusOf(session) });
    } catch (err) {
      if (signal?.aborted) return;
      set({
        status: 'error',
        error: err instanceof Error ? err.message : '未知错误',
      });
    }
  },
  setSession(session) {
    set({ session, status: statusOf(session), error: null });
  },
  clearSession() {
    set({ session: null, status: 'anonymous', error: null });
  },
}));
