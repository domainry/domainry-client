# Verdent Deck 企业版

桌面端和 Web 默认入口共用 `enterprise-deck` 工作台。桌面端 Tauri 和浏览器共用构建目录 `apps/web/dist`。两者通过 `apps/web/src/enterprise/host.ts` 接入 Praxis Code。

## 本机开发

- 企业登录使用 Praxis 账号。Codex 和 Claude Code 各自使用本机 CLI 的登录状态和模型列表。菜单第一项 Verdent 目前仅作展示。
- 桌面端初始化本机 Praxis Code，向 Control 申请设备授权。项目目录选择、终端和 MCP 管理由桌面端提供。
- 浏览器开发入口仅监听 `127.0.0.1:4173`，复用同一台机器上已有的 Praxis Code 和设备授权。每次请求都由 Control 核对浏览器账号是否有权使用该设备授权。同一台机器、同一企业账号下，已完成的任务由 Praxis Code 存在本机 SQLite 中。刷新或重新登录后可在另一端打开已授权项目的对话。当本机 Code 进程和设备授权仍然有效，重新打开工作台可接入运行中的原任务。其他窗口在审批窗口关闭、占用到期后可继续审批。Code 进程重启后不会重发中断的提示词。
- 本机 Web 预览要求本地企业服务位于 `http://127.0.0.1:31800`。只有静态文件时无法访问本机 CLI。已分配云端工作区时通过 Control 获取授权，再经 Relay 访问云端 Runtime。连接失败时不会自动改用本机。

桌面开发和独立 Web 预览使用同一个端口。需要同时验证浏览器和桌面端时，先用已构建的桌面应用登录，然后在项目根目录启动 Web 预览。

```bash
pnpm --filter @domainry/client-web dev
```

开发桌面客户端

```bash
pnpm install
pnpm dev:desktop
```

生成当前平台安装包

```bash
pnpm package:desktop
```

## Client Core 的云端验收

以下脚本单独验证 Client Core 的云端流程。验收从 Console 创建临时工程师账号，并依次经过 Identity Role Assignment、Secret、Model、Model Policy、Budget、Git Provider Connection、RepositoryBinding、EnvironmentBlueprint 和 Environment。Runtime 必须从 Environment 绑定的公开仓库启动，脚本不会在空 Workspace 中伪造 `git init`。

```bash
export DOMAINRY_E2E_REPOSITORY_CLONE_URL='https://github.com/example/domainry-e2e-fixture.git'
export DOMAINRY_E2E_REPOSITORY_BRANCH='main'
export DOMAINRY_E2E_PROVIDER_MODEL='gpt-5'
export DOMAINRY_E2E_PROVIDER_SECRETS_JSON='{"OPENAI_API_KEY":"replace-me"}'
pnpm --filter @domainry/client-core acceptance:local
```

`DOMAINRY_E2E_REPOSITORY_CLONE_URL` 当前必须是无用户名、密码和 Token 的公开 HTTPS 地址；私有 Git 凭据尚未进入 Runtime 的一次性引导边界，不能用 URL 内嵌凭据绕过。可选变量包括 `DOMAINRY_CONSOLE_URL`、`DOMAINRY_CONSOLE_LOGIN`、`DOMAINRY_CONSOLE_PASSWORD`、`DOMAINRY_E2E_GIT_PROVIDER_ENDPOINT`、`DOMAINRY_E2E_PROVIDER`、`DOMAINRY_E2E_PROVIDER_PROTOCOL`、模型上下文/输出上限与成本参数。验收成功必须同时得到真实仓库 Diff、手机签名审批、断线续跑、Runtime 重启持久化、双端 Event Log 一致性和对应 Run 的 Usage Ledger 记录。
