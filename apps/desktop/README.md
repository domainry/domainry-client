# Verdent 企业版桌面端

Web 和 Tauri 共用 `enterprise-deck` 工作台。Web 服务读取 `apps/web/dist`，Tauri 在打包时嵌入同一目录。桌面端通过原生桥管理本机项目和 Praxis Code 进程，浏览器通过 Web 服务访问本机能力。企业分配的云端工作区通过 Control 和 Relay 连接。

## 桌面打包

在客户端仓库根目录执行 `pnpm package:desktop`。在目标平台本机打包，默认从同级 `praxis-code` 仓库构建 release 版 goose。也可通过 `PRAXIS_LOCAL_CODE_BIN` 指定已构建的可信可执行文件绝对路径。脚本会执行该文件的 `local-serve --help` 检查启动参数，参数不全时停止打包。该检查不验证发布签名。

Tauri 按 `tauri.package.conf.json` 将 Code 作为独立可执行文件随应用安装。macOS 包内路径为 `Verdent.app/Contents/MacOS/praxis-code`。包内不含用户的 Codex、Claude Code 或登录凭据。

## Development

```bash
pnpm install
pnpm dev:desktop
```

客户端默认连接 `http://127.0.0.1:31800` 的 Domainry Console；也可以在连接栏切换到 Cloud/Enterprise Console HTTPS 地址。浏览器和原生壳不再直连 Control，所有编码控制请求都由 Console 携带短期签名用户与设备上下文转发。

打包后的 Tauri 页面使用本地应用协议，与 Cloud/Enterprise Console 不属于同一站点，不能依赖 WebView 自动发送 Identity 的 `SameSite=Lax` 刷新 Cookie。Desktop 因此只把登录、MFA、刷新和退出请求交给 Rust 原生会话桥：桥内使用禁止重定向的内存 Cookie Jar 保存 HttpOnly Cookie，只向 Web 层返回短期 Access Token 与权限快照。Refresh Token 不进入 JavaScript、localStorage、sessionStorage 或 IndexedDB；应用退出后原生 Cookie Jar 随进程销毁，需要重新登录。非 loopback Console 强制使用 HTTPS。
