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

- `ci.yml`：PR / 手动 / `cd.yml` 复用（`workflow_call`），并向 CD 输出 `app` / `infra` 变更判定
  - 路径过滤统一定义在 [.github/filters.yaml](.github/filters.yaml)；workflow/action 变更同时命中 `app` 与 `infra`，以便真实验证新 workflow 的完整链路
  - `app` 变更（`packages/web`、`packages/api`、根配置、workflow）：`typecheck` / `lint` / `format:check` / `test` / `build`，上传 `web-dist` 构建产物
  - `infra` 变更（`packages/infra`、`packages/api`、workflow）：`cdk synth`；非 fork PR 再经 OIDC 打印 `sub` claim 并执行 `cdk diff`
- `cd.yml`：`push` 到 `main` 或手动触发，面向**开发环境**
  - 顶层 `on.push.paths` 排除确定无需部署的路径（文档、rulesets 等），其余 push 才触发 CD；`workflow_dispatch` 可手动强制触发
  - 先通过 `workflow_call` 在 `main` 最终 commit 上重跑 CI，并消费其 `app`/`infra` 判定与 `web-dist` 产物
  - `infra` 与 `app` 同时变更时先 `deploy-infra` 再 `deploy-app`；只变更其一则只跑对应 job；两者都未变更则打印提示并尽快结束
  - 部署 job 仅经 OIDC 执行 `aws sts get-caller-identity` 并打印「示意部署」notice，**不执行 `cdk deploy`、不创建云上业务资源**；生产环境规划为 infra 与 app 完全分离、infra 纯手动触发
- `.github/actions/oidc-sub`：复用型 composite action，使用 `ACTIONS_ID_TOKEN_REQUEST_URL/TOKEN` 只解码输出 `iss` / `aud` / `sub`，不打印原始 JWT
- 只读角色：`arn:aws:iam::636824163002:role/github-actions-readonly`，信任策略限定 `hujp/smallest-website` 的 `main` 与 `pull_request`（不可变 `sub` 格式为数字 ID）

## Rulesets（main 分支保护）

`main` 的保护规则以 [.github/rulesets/main.json](.github/rulesets/main.json) 为唯一真源，通过 `gh api` 幂等同步到 GitHub；脚本不写死规则字段，后续调整保护规则只需修改该 JSON。

包含的规则：禁止删除与强推、要求线性历史（仅允许 squash / rebase 合并）、强制通过 PR（单人仓库不要求审批人）、要求 `changes` / `app` / `infra` 检查通过且 PR 基于最新 `main`、不设置 bypass actor。

前置条件：

- 本地安装 [GitHub CLI](https://cli.github.com/) 并执行 `gh auth login`
- 令牌需具备本仓库 `Administration: read/write`（以及 `Metadata: read`）；内置 `GITHUB_TOKEN` 无此权限

```bash
npm run repo:check   # 只比对线上状态与 JSON，有漂移时退出码 1
npm run repo:apply   # 按 JSON 创建或更新 ruleset，并再次校验 0 漂移
```

说明：

- 通过 API 更新 ruleset 不产生 commit，因此不会触发 CI/CD；仅修改 `.github/rulesets/main.json` 的 PR 只运行 `changes` job 中的最小 JSON 校验，`app` / `infra` 均跳过
- 因为 `bypass_actors` 为空，包括仓库管理员在内的直推都会被拦截；紧急放开时可把 JSON 中 `enforcement` 改为 `disabled` 后执行 `npm run repo:apply`

## 决策记录

见 [docs/decisions.md](docs/decisions.md)。

## 许可证

MIT
