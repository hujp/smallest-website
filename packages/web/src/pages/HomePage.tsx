import { startLogin } from '../api/session';

export function HomePage() {
  return (
    <main className="card">
      <h1>smallest-website</h1>
      <p>练习 React 骨架、GitHub OAuth、AWS CDK 与 GitHub Actions OIDC。</p>
      <button type="button" onClick={startLogin}>
        使用 GitHub 登录
      </button>
    </main>
  );
}
