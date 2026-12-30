# smallest-website

一个用于练习的极简全栈项目：React 项目骨架、GitHub OAuth 授权码流程、AWS CDK 与 GitHub Actions OIDC。

> **范围约定**：本项目**不执行 `cdk deploy`、不在云上创建业务资源**。CD/CI 通过 OIDC 扮演只读角色，CD 只执行 `aws sts get-caller-identity`，PR CI 执行构建、测试、`cdk synth` / `cdk diff` 并打印 OIDC `sub` claim。

## 目录结构（npm workspaces）

```
packages/
├── web/     Vite + React + TypeScript + react-router + zod + zustand + vitest
├── api/     Hono app（/auth/*）+ 本地 Node server + Lambda handler
└── infra/   AWS CDK 三栈：静态站点 / OAuth API / GitHub OIDC 角色
```

## 本地快速开始

```bash
npm install
cp .env.example .env.local   # 填入 GitHub OAuth App 的 Client ID / Secret 与 SESSION_SECRET
npm run dev                  # 终端 1：Vite :5173，/auth 代理到 :8787
npm run dev:api              # 终端 2：Hono API :8787
npm test
npm run lint
npm run typecheck
npm run build
npm run synth                 # 本地 CDK synth（不部署）
npm run diff                  # 本地/只读角色 CDK diff（不部署）
```

GitHub OAuth App 配置：

- Homepage URL: `http://localhost:5173`
- Authorization callback URL: `http://localhost:5173/auth/callback`

本地通过 Vite 反向代理 `/auth` 到 API wrapper (`:8787`)，浏览器与 API 同源，Cookie 为第一方 `HttpOnly; SameSite=Lax`。

## 登录流程

```
/  --> GET /auth/login --> 302 https://github.com/login/oauth/authorize (带 state)
   <-- GitHub 302 /auth/callback?code=...&state=...
   <-- 校验 state、换取 token、获取用户信息、设会话 Cookie、302 /logged-in
/logged-in --> GET /auth/session --> Zustand 显示已登录状态
```

## 安全约定

- `.env.local` 已被 `.gitignore` 排除，密钥仅本地 API 读取，不进入前端 bundle、CDK 代码或 CI 日志
- `SESSION_SECRET` 用 `crypto.randomBytes(32)` 本地生成，用于签名会话 Cookie
- 所有环境变量与 API 入参均通过 zod 校验

## CI / CD（GitHub Actions）

- `ci.yml`：PR 到 `main` 时由 `dorny/paths-filter` 判断变更范围
  - `app` 变更（`packages/web`、`packages/api`、根配置）：`typecheck` / `lint` / `format:check` / `test` / `build`
  - `infra` 变更（`packages/infra`、`packages/api`、workflow）：`cdk synth`；同仓 PR 再经 OIDC 打印 `sub` claim 并执行 `cdk diff`（fork PR 跳过需 OIDC 的步骤）
- `cd.yml`：`push` 到 `main` 或手动触发（建议在 `main` 上触发），OIDC 打印 `sub` 后仅执行 `aws sts get-caller-identity`，**不执行 `cdk deploy`**
- `.github/actions/oidc-sub`：复用型 composite action，使用 `ACTIONS_ID_TOKEN_REQUEST_URL/TOKEN` 只解码输出 `iss` / `aud` / `sub`，不打印原始 JWT
- 只读角色：`arn:aws:iam::636824163002:role/github-actions-readonly`，信任策略限定 `hujp/smallest-website` 的 `main` 与 `pull-request`

## 决策记录

见 [docs/decisions.md](docs/decisions.md)。

## 许可证

MIT
