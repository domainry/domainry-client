# domainry-client

Domainry 工程师编码环境包含共享 Client Core、PWA、Rust/Tauri Desktop 客户端和职业角色模块。

- Desktop 位于 `apps/desktop`，原生宿主由 Rust/Tauri 实现，不使用 Electron。
- Desktop、Web 和手机 PWA 复用同一套工程师页面与 Client Core，产品可见品牌统一为 Domainry Code。
- Desktop 不启动本机 Agent 或直接挂载物理目录；它与 Web/PWA 一样通过 Control 连接 Local/Cloud Node 的 Workspace Container。
- Goose Runtime、Session 与 Run 始终由 Workspace Container 持有，关闭客户端不结束 Run。
- 每个客户端安装必须向 `WorkspaceHttpSessionAdapter` 提供持久化的 `PendingConversationMessageStore`。Guard 不可用、网络中断或等待人工复核时，存储必须跨进程重启保留同一 `message_id` 与内容指纹；Core 不提供会静默退化为内存的默认实现。

开发桌面客户端：

```bash
pnpm install
pnpm dev:desktop
```

生成当前平台安装包：

```bash
pnpm package:desktop
```

真实工程师闭环验收从 Console 创建临时工程师账号，并依次经过 Identity Role Assignment、Secret、Model、Model Policy、Budget、Git Provider Connection、RepositoryBinding、EnvironmentBlueprint 和 Environment。Runtime 必须从 Environment 绑定的公开仓库启动，脚本不会在空 Workspace 中伪造 `git init`。

```bash
export DOMAINRY_E2E_REPOSITORY_CLONE_URL='https://github.com/example/domainry-e2e-fixture.git'
export DOMAINRY_E2E_REPOSITORY_BRANCH='main'
export DOMAINRY_E2E_PROVIDER_MODEL='gpt-5'
export DOMAINRY_E2E_PROVIDER_SECRETS_JSON='{"OPENAI_API_KEY":"replace-me"}'
pnpm --filter @domainry/client-core acceptance:local
```

`DOMAINRY_E2E_REPOSITORY_CLONE_URL` 当前必须是无用户名、密码和 Token 的公开 HTTPS 地址；私有 Git 凭据尚未进入 Runtime 的一次性引导边界，不能用 URL 内嵌凭据绕过。可选变量包括 `DOMAINRY_CONSOLE_URL`、`DOMAINRY_CONSOLE_LOGIN`、`DOMAINRY_CONSOLE_PASSWORD`、`DOMAINRY_E2E_GIT_PROVIDER_ENDPOINT`、`DOMAINRY_E2E_PROVIDER`、`DOMAINRY_E2E_PROVIDER_PROTOCOL`、模型上下文/输出上限与成本参数。验收成功必须同时得到真实仓库 Diff、手机签名审批、断线续跑、Runtime 重启持久化、双端 Event Log 一致性和对应 Run 的 Usage Ledger 记录。
