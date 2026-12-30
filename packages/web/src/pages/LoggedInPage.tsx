import { useEffect } from 'react';
import { Link } from 'react-router';
import { logout, startLogin } from '../api/session';
import { useAuthStore } from '../store/authStore';

export function LoggedInPage() {
  const { status, session, error, loadSession, clearSession } = useAuthStore();

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);

  if (status === 'idle' || status === 'loading') {
    return <main className="card">正在读取登录状态…</main>;
  }

  if (status === 'error') {
    return <main className="card">读取登录状态失败：{error}</main>;
  }

  if (!session?.authenticated) {
    return (
      <main className="card">
        <h1>尚未登录</h1>
        <button type="button" onClick={startLogin}>
          使用 GitHub 登录
        </button>
        <p>
          <Link to="/">返回首页</Link>
        </p>
      </main>
    );
  }

  const { user } = session;

  async function handleLogout() {
    await logout();
    clearSession();
  }

  return (
    <main className="card">
      <h1>已登录 ✅</h1>
      <p>提供方：GitHub</p>
      <p>用户名：{user.login}</p>
      {user.name && <p>昵称：{user.name}</p>}
      <button type="button" onClick={() => void handleLogout()}>
        退出登录
      </button>
      <p>
        <Link to="/">返回首页</Link>
      </p>
    </main>
  );
}
