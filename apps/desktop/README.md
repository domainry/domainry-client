# Domainry Code Desktop

Domainry Code Desktop 是 Web/PWA 工程师客户端的 Rust/Tauri 原生壳。Desktop、Web 和 Mobile 使用同一套页面、Client Core、Control 连接和 Runtime 事件协议。

## Runtime ownership

- Tauri 只拥有原生窗口，不启动 Goose、Workspace Host，也不直接访问物理机项目目录。
- Workspace 生命周期统一通过 Control 管理，由 Local/Cloud Node 在隔离 Container 中启动 Runtime。
- Session、Run、文件、Diff、Terminal、审批和事件重放都通过 Workspace Connection 访问同一个 Runtime。
- Electron 不属于本应用。

## Development

```bash
pnpm install
pnpm dev:desktop
```

客户端默认连接 `http://127.0.0.1:31800` 的 Domainry Console；也可以在连接栏切换到 Cloud/Enterprise Console HTTPS 地址。浏览器和原生壳不再直连 Control，所有编码控制请求都由 Console 携带短期签名用户与设备上下文转发。

打包后的 Tauri 页面使用本地应用协议，与 Cloud/Enterprise Console 不属于同一站点，不能依赖 WebView 自动发送 Identity 的 `SameSite=Lax` 刷新 Cookie。Desktop 因此只把登录、MFA、刷新和退出请求交给 Rust 原生会话桥：桥内使用禁止重定向的内存 Cookie Jar 保存 HttpOnly Cookie，只向 Web 层返回短期 Access Token 与权限快照。Refresh Token 不进入 JavaScript、localStorage、sessionStorage 或 IndexedDB；应用退出后原生 Cookie Jar 随进程销毁，需要重新登录。非 loopback Console 强制使用 HTTPS。
