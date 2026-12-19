use std::{
    collections::HashMap,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    process::Command,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use reqwest::{
    cookie::{CookieStore, Jar},
    redirect::Policy,
    Client, Url,
};
use serde_json::{json, Value};
use tauri::State;

mod local_cli;
mod local_service;
mod projects;
mod relay;
mod terminal;

use relay::DesktopRelayState;

const MAX_IDENTITY_RESPONSE_BYTES: usize = 256 * 1024;
const MAX_OAUTH_CALLBACK_REQUEST_BYTES: usize = 16 * 1024;
const OAUTH_CALLBACK_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Clone)]
struct IdentityClient {
    http: Client,
    cookies: Arc<Jar>,
}

// Control uses per-request bearer tokens. Never share the Identity cookie jar.
struct ControlHttp(Client);

impl ControlHttp {
    fn new() -> reqwest::Result<Self> {
        Client::builder()
            .redirect(Policy::none())
            .timeout(Duration::from_secs(30))
            .build()
            .map(Self)
    }
}

#[derive(Default)]
struct DesktopIdentityState {
    clients: Mutex<HashMap<String, IdentityClient>>,
}

#[derive(Default)]
struct DesktopCodexOAuthState {
    active: Arc<Mutex<Option<OAuthAttempt>>>,
}

struct OAuthAttempt {
    id: String,
    listener: TcpListener,
    pending: Option<TcpStream>,
}

impl DesktopCodexOAuthState {
    fn take(&self, id: &str) -> Option<OAuthAttempt> {
        let mut active = self.active.lock().ok()?;
        active.take_if(|attempt| attempt.id == id)
    }
}

impl DesktopIdentityState {
    fn client(&self, console_url: &str) -> Result<(Url, IdentityClient), String> {
        let base = console_origin(console_url)?;
        let key = base.as_str().to_owned();
        let mut clients = self
            .clients
            .lock()
            .map_err(|_| "桌面身份会话状态不可用".to_owned())?;
        if let Some(client) = clients.get(&key) {
            return Ok((base, client.clone()));
        }
        let cookies = Arc::new(Jar::default());
        let http = Client::builder()
            .cookie_provider(cookies.clone())
            .redirect(Policy::none())
            .timeout(Duration::from_secs(20))
            .user_agent("Domainry-Code-Desktop/0.1")
            .build()
            .map_err(|error| format!("无法创建桌面身份会话：{error}"))?;
        let client = IdentityClient { http, cookies };
        clients.insert(key, client.clone());
        Ok((base, client))
    }

    fn refresh_client(&self, console_url: &str) -> Result<(Url, IdentityClient), String> {
        let base = console_origin(console_url)?;
        let url = identity_endpoint(&base, &["api", "auth", "refresh"])?;
        let client = self
            .clients
            .lock()
            .map_err(|_| "桌面身份会话状态不可用")?
            .get(base.as_str())
            .filter(|client| client.cookies.cookies(&url).is_some())
            .cloned()
            .ok_or("请登录企业控制台")?;
        Ok((url, client))
    }

    fn remove(&self, console_url: &str) -> Result<(), String> {
        let key = console_origin(console_url)?.as_str().to_owned();
        self.clients
            .lock()
            .map_err(|_| "桌面身份会话状态不可用".to_owned())?
            .remove(&key);
        Ok(())
    }
}

#[tauri::command]
async fn desktop_identity_login(
    state: State<'_, DesktopIdentityState>,
    console_url: String,
    login: String,
    password: String,
) -> Result<Value, String> {
    let (base, client) = state.client(&console_url)?;
    identity_request(
        client,
        identity_endpoint(&base, &["api", "auth", "login"])?,
        json!({ "login": login, "password": password }),
        None,
    )
    .await
}

#[tauri::command]
async fn desktop_identity_refresh(
    state: State<'_, DesktopIdentityState>,
    console_url: String,
) -> Result<Value, String> {
    let (url, client) = state.refresh_client(&console_url)?;
    identity_request(client, url, json!({}), None).await
}

#[tauri::command]
async fn desktop_identity_verify(
    state: State<'_, DesktopIdentityState>,
    console_url: String,
    provider: String,
    challenge_state: String,
    code: String,
) -> Result<Value, String> {
    if provider.trim().is_empty() {
        return Err("身份验证 Provider 不能为空".to_owned());
    }
    let (base, client) = state.client(&console_url)?;
    identity_request(
        client,
        identity_endpoint(&base, &["api", "auth", "providers", &provider, "verify"])?,
        json!({ "state": challenge_state, "code": code }),
        None,
    )
    .await
}

#[tauri::command]
async fn desktop_identity_logout(
    state: State<'_, DesktopIdentityState>,
    console_url: String,
    access_token: String,
    tenant_id: String,
) -> Result<(), String> {
    let (base, client) = state.client(&console_url)?;
    identity_request(
        client,
        identity_endpoint(&base, &["api", "auth", "logout"])?,
        json!({}),
        Some((&access_token, &tenant_id)),
    )
    .await?;
    state.remove(&console_url)
}

#[tauri::command]
async fn desktop_codex_oauth_start(
    state: State<'_, DesktopCodexOAuthState>,
    authorization_url: String,
    attempt_id: String,
) -> Result<String, String> {
    let expected_state = validate_codex_authorization_url(&authorization_url)?;
    {
        let mut active = state.active.lock().map_err(|_| "登录状态不可用")?;
        // A WebView reload can strand the previous callback without a consumer.
        active.take();
        let listener = TcpListener::bind(("127.0.0.1", 1455))
            .map_err(|_| "登录端口被其他程序占用，请改用设备码登录")?;
        listener
            .set_nonblocking(true)
            .map_err(|_| "无法启动登录监听")?;
        open_default_browser(&authorization_url)?;
        *active = Some(OAuthAttempt {
            id: attempt_id.clone(),
            listener,
            pending: None,
        });
    }
    let active = Arc::clone(&state.active);
    let id = attempt_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        accept_codex_oauth_callback(active, &id, &expected_state)
    })
    .await
    .unwrap_or_else(|_| Err("登录回调任务失败".into()));
    if result.is_err() {
        state.take(&attempt_id);
    }
    result
}

#[tauri::command]
fn desktop_codex_oauth_cancel(state: State<'_, DesktopCodexOAuthState>, attempt_id: String) {
    state.take(&attempt_id);
}

#[tauri::command]
fn desktop_codex_oauth_complete(
    state: State<'_, DesktopCodexOAuthState>,
    attempt_id: String,
    html: String,
    success: bool,
) -> Result<(), String> {
    let mut stream = state
        .take(&attempt_id)
        .and_then(|attempt| attempt.pending)
        .ok_or_else(|| "没有等待响应的 Codex OAuth 回调".to_owned())?;
    let status = if success { "200 OK" } else { "502 Bad Gateway" };
    let body = if success {
        html
    } else {
        format!(
            "<!doctype html><meta charset=\"utf-8\"><title>Praxis Code 登录失败</title><h1>Codex 登录失败</h1><p>{}</p>",
            escape_html(&html)
        )
    };
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{body}",
        body.len()
    );
    let result = stream
        .write_all(response.as_bytes())
        .map_err(|error| format!("无法返回 Codex OAuth 登录结果：{error}"));
    result
}

fn validate_codex_authorization_url(value: &str) -> Result<String, String> {
    let url = Url::parse(value).map_err(|_| "Codex OAuth 授权地址无效".to_owned())?;
    if url.scheme() != "https"
        || url.host_str() != Some("auth.openai.com")
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
    {
        return Err("Codex OAuth 授权地址不是 OpenAI 安全地址".to_owned());
    }
    if unique_query_value(&url, "redirect_uri").as_deref()
        != Some("http://127.0.0.1:1455/auth/callback")
    {
        return Err("Codex OAuth 授权地址包含非预期回调".to_owned());
    }
    unique_query_value(&url, "state").ok_or_else(|| "Codex OAuth 授权地址的 state 无效".to_owned())
}

fn unique_query_value(url: &Url, name: &str) -> Option<String> {
    let mut values = url.query_pairs().filter(|(key, _)| key == name);
    let (_, value) = values.next()?;
    (!value.is_empty() && values.next().is_none()).then(|| value.into_owned())
}

fn accept_codex_oauth_callback(
    active: Arc<Mutex<Option<OAuthAttempt>>>,
    id: &str,
    expected_state: &str,
) -> Result<String, String> {
    let deadline = Instant::now() + OAUTH_CALLBACK_TIMEOUT;
    loop {
        if Instant::now() >= deadline {
            return Err(
                "5 分钟内未收到 Codex 授权回调。请关闭旧授权页，重新点击下方按钮，或切换到设备码。"
                    .to_owned(),
            );
        }
        let accepted = active
            .lock()
            .map_err(|_| "登录状态不可用")?
            .as_ref()
            .filter(|a| a.id == id)
            .ok_or("登录已取消")?
            .listener
            .accept();
        match accepted {
            Ok((mut stream, peer)) => {
                if !peer.ip().is_loopback() {
                    continue;
                }
                stream
                    .set_read_timeout(Some(Duration::from_secs(5)))
                    .map_err(|error| format!("无法配置 Codex OAuth 回调连接：{error}"))?;
                match read_codex_oauth_callback(&mut stream, expected_state) {
                    Ok(raw_query) => {
                        active
                            .lock()
                            .map_err(|_| "登录状态不可用")?
                            .as_mut()
                            .filter(|a| a.id == id)
                            .ok_or("登录已取消")?
                            .pending = Some(stream);
                        return Ok(raw_query);
                    }
                    Err(CodexCallbackReadError::Ignore) => {
                        let _ = stream.write_all(
                            b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                        );
                        continue;
                    }
                    Err(CodexCallbackReadError::Fatal(message)) => return Err(message),
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(error) => return Err(format!("接收 Codex OAuth 回调失败：{error}")),
        }
    }
}

enum CodexCallbackReadError {
    Ignore,
    Fatal(String),
}

fn read_codex_oauth_callback(
    stream: &mut TcpStream,
    expected_state: &str,
) -> Result<String, CodexCallbackReadError> {
    let mut request = Vec::new();
    let mut buffer = [0_u8; 1024];
    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
        let read = stream.read(&mut buffer).map_err(|error| {
            if matches!(
                error.kind(),
                std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
            ) {
                CodexCallbackReadError::Ignore
            } else {
                CodexCallbackReadError::Fatal(format!("读取 Codex OAuth 回调失败：{error}"))
            }
        })?;
        if read == 0 {
            return Err(CodexCallbackReadError::Ignore);
        }
        request.extend_from_slice(&buffer[..read]);
        if request.len() > MAX_OAUTH_CALLBACK_REQUEST_BYTES {
            return Err(CodexCallbackReadError::Fatal(
                "Codex OAuth 回调请求超过大小限制".to_owned(),
            ));
        }
    }
    let request = std::str::from_utf8(&request)
        .map_err(|_| CodexCallbackReadError::Fatal("Codex OAuth 回调不是有效文本".to_owned()))?;
    let request_line = request
        .lines()
        .next()
        .ok_or_else(|| CodexCallbackReadError::Fatal("Codex OAuth 回调缺少请求行".to_owned()))?;
    let mut parts = request_line.split_whitespace();
    let method = parts.next();
    let target = parts.next();
    let version = parts.next();
    if method != Some("GET") || version != Some("HTTP/1.1") || parts.next().is_some() {
        return Err(CodexCallbackReadError::Ignore);
    }
    let target = target.ok_or(CodexCallbackReadError::Ignore)?;
    let url = Url::parse(&format!("http://localhost{target}"))
        .map_err(|_| CodexCallbackReadError::Ignore)?;
    if url.path() != "/auth/callback" {
        return Err(CodexCallbackReadError::Ignore);
    }
    // A late redirect from a previous challenge must not consume the current listener.
    let mut results = url
        .query_pairs()
        .filter(|(key, _)| key == "code" || key == "error");
    if unique_query_value(&url, "state").as_deref() != Some(expected_state)
        || !results.next().is_some_and(|(_, value)| !value.is_empty())
        || results.next().is_some()
    {
        return Err(CodexCallbackReadError::Ignore);
    }
    url.query()
        .map(str::to_owned)
        .ok_or(CodexCallbackReadError::Ignore)
}

#[tauri::command]
fn desktop_open_codex_device_login() -> Result<(), String> {
    open_default_browser("https://auth.openai.com/codex/device")
}

fn open_default_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let mut command = Command::new("/usr/bin/open");
    #[cfg(target_os = "linux")]
    let mut command = Command::new("xdg-open");
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut command = Command::new("cmd");
        command.args(["/C", "start", ""]);
        command
    };
    command
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("无法打开默认浏览器：{error}"))
}

fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

#[tauri::command]
async fn desktop_control_session(
    state: State<'_, DesktopIdentityState>,
    console_url: String,
    tenant_id: String,
) -> Result<Value, String> {
    application_session(&state, &console_url, &tenant_id, "code", "praxis-control").await
}

async fn application_session(
    state: &DesktopIdentityState,
    console_url: &str,
    tenant_id: &str,
    service: &str,
    audience: &str,
) -> Result<Value, String> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use rand_core::{OsRng, RngCore};
    use sha2::{Digest, Sha256};

    let (base, client) = state.client(console_url)?;
    let mut nonce = [0_u8; 64];
    OsRng.fill_bytes(&mut nonce);
    let verifier = URL_SAFE_NO_PAD.encode(&nonce[..32]);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let expected_state = URL_SAFE_NO_PAD.encode(&nonce[32..]);
    let callback = identity_endpoint(&base, &["api", service, "v1", "auth", "callback"])?;
    let mut authorize = identity_endpoint(&base, &["api", "auth", "authorize"])?;
    authorize.query_pairs_mut().extend_pairs([
        ("client_id", audience),
        ("redirect_uri", callback.as_str()),
        ("state", &expected_state),
        ("code_challenge", &challenge),
        ("code_challenge_method", "S256"),
    ]);
    let response = client
        .http
        .get(authorize)
        .send()
        .await
        .map_err(|_| "无法连接工作区授权服务")?;
    if !matches!(response.status().as_u16(), 302 | 303) {
        return Err(format!("工作区授权失败（{}）", response.status().as_u16()));
    }
    let mut returned = response
        .headers()
        .get("location")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| Url::parse(value).ok())
        .ok_or("工作区授权回调地址无效")?;
    let mut code = None;
    let mut verified = false;
    for (key, value) in returned.query_pairs() {
        match key.as_ref() {
            "code" if code.is_none() && !value.is_empty() => code = Some(value.into_owned()),
            "state" if !verified && value == expected_state => verified = true,
            _ => return Err("工作区授权回调参数无效".into()),
        }
    }
    returned.set_query(None);
    if !verified || returned != callback {
        return Err("工作区授权回调校验失败".into());
    }
    identity_request(
        client,
        identity_endpoint(&base, &["api", service, "v1", "auth", "code", "exchange"])?,
        json!({"tenant_id": tenant_id, "code": code.ok_or("缺少工作区授权码")?,
            "code_verifier": verifier, "return_url": callback.as_str()}),
        None,
    )
    .await
}

#[tauri::command]
async fn desktop_plugin_catalog(
    state: State<'_, DesktopIdentityState>,
    control: State<'_, ControlHttp>,
    console_url: String,
    tenant_id: String,
    user_id: String,
    operation: Option<String>,
    plugin_key: Option<String>,
    body: Option<String>,
) -> Result<Value, String> {
    let session = application_session(
        &state,
        &console_url,
        &tenant_id,
        "plugins",
        "praxis-plugins",
    )
    .await
    .map_err(|_| "无法取得企业插件目录授权")?;
    if session["tenant_id"].as_str() != Some(tenant_id.as_str())
        || session["user"]["user_id"].as_str() != Some(user_id.as_str())
    {
        return Err("插件身份与当前账号不匹配".into());
    }
    let token = session["access_token"]
        .as_str()
        .filter(|v| !v.is_empty())
        .ok_or("插件授权无效")?;
    let base = console_origin(&console_url)?;
    let request = match operation.as_deref() {
        None => {
            let mut url =
                identity_endpoint(&base, &["api", "plugins-management", "v1", "catalog"])?;
            url.query_pairs_mut().append_pair("approved_only", "true");
            control.0.get(url)
        }
        Some(action @ ("install" | "invoke")) => {
            let key = plugin_key.as_deref().ok_or("缺少插件标识")?;
            if key.len() > 128
                || !key.starts_with(|c: char| c.is_ascii_alphanumeric())
                || !key
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
            {
                return Err("无效的插件标识".into());
            }
            let url = identity_endpoint(
                &base,
                &["api", "plugins-management", "v1", "packages", key, action],
            )?;
            control
                .0
                .post(url)
                .header("content-type", "application/json")
                .body(body.ok_or("缺少插件参数")?)
        }
        _ => return Err("无效的插件操作".into()),
    };
    let response = request
        .bearer_auth(token)
        .send()
        .await
        .map_err(|_| "无法连接插件服务")?;
    if !response.status().is_success() {
        return Err(format!("插件请求失败（{}）", response.status().as_u16()));
    }
    response.json().await.map_err(|_| "插件响应无效".into())
}

#[tauri::command]
async fn desktop_control_request(
    control: State<'_, ControlHttp>,
    console_url: String,
    path: String,
    access_token: String,
    body: Option<String>,
    idempotency_key: Option<String>,
) -> Result<Value, String> {
    let base = console_origin(&console_url)?;
    let segments: Vec<_> = path.trim_start_matches('/').split('/').collect();
    if !matches!(
        segments.as_slice(),
        ["api", "code", "v1", "config" | "nodes" | "workspaces", ..]
            | ["api", "code", "v1", "workspaces", _, "connection"]
            | ["api", "code", "v1", "execution-placement"]
            | ["api", "code", "v1", "execution-placement", _]
            | ["api", "code", "v1", "personal-devices", "grants"]
            | [
                "api",
                "code",
                "v1",
                "personal-devices",
                "grants",
                "verify" | "revoke"
            ]
            | [
                "api",
                "code",
                "v1",
                "personal-devices",
                "sessions",
                "attach"
            ]
    ) || segments.iter().any(|segment| {
        segment.is_empty()
            || !segment
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
    }) {
        return Err("无效的工作区接口地址".into());
    }
    let url = identity_endpoint(&base, &segments)?;
    let client = &control.0;
    let mut request = match body {
        Some(data) => client
            .post(url)
            .header("content-type", "application/json")
            .body(data),
        None => client.get(url),
    };
    if let Some(key) = idempotency_key {
        request = request.header("idempotency-key", key);
    }
    let response = request
        .bearer_auth(access_token)
        .header("accept", "application/json")
        .send()
        .await
        .map_err(|_| "工作区请求失败")?;
    let status = response.status().as_u16();
    let body = response.text().await.map_err(|_| "工作区响应读取失败")?;
    Ok(json!({"status": status, "body": body}))
}

fn connection_refused(mut error: &(dyn std::error::Error + 'static)) -> bool {
    loop {
        if let Some(io) = error.downcast_ref::<std::io::Error>() {
            if io.kind() == std::io::ErrorKind::ConnectionRefused {
                return true;
            }
        }
        let Some(source) = error.source() else {
            return false;
        };
        error = source;
    }
}

async fn identity_request(
    client: IdentityClient,
    url: Url,
    input: Value,
    session: Option<(&str, &str)>,
) -> Result<Value, String> {
    let local_login = url.path() == "/api/auth/login"
        && matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"));
    let cookies = client.cookies.cookies(&url);
    let csrf = cookies
        .as_ref()
        .and_then(|value| value.to_str().ok())
        .and_then(|raw| {
            raw.split(';')
                .find_map(|pair| pair.trim().strip_prefix("praxis_console_csrf="))
        });
    let origin = url.origin().ascii_serialization();
    let mut request = client
        .http
        .post(url)
        .header("accept", "application/json")
        .header("origin", origin)
        .header("x-domainry-product-surface", "engineer_workspace")
        .json(&input);
    if let Some(token) = csrf {
        request = request.header("x-csrf-token", token);
    }
    if let Some((access_token, tenant_id)) = session {
        request = request
            .bearer_auth(access_token)
            .header("x-tenant-id", tenant_id);
    }
    let response = request.send().await.map_err(|error| {
        if local_login && error.is_connect() && connection_refused(&error) {
            "local_login_connection_refused".to_owned()
        } else {
            format!("Console 身份请求失败：{error}")
        }
    })?;
    let status = response.status();
    if response
        .content_length()
        .is_some_and(|length| length > MAX_IDENTITY_RESPONSE_BYTES as u64)
    {
        return Err("Console 身份响应超过大小限制".to_owned());
    }
    let body = response
        .bytes()
        .await
        .map_err(|error| format!("无法读取 Console 身份响应：{error}"))?;
    if body.len() > MAX_IDENTITY_RESPONSE_BYTES {
        return Err("Console 身份响应超过大小限制".to_owned());
    }
    if !status.is_success() {
        let detail = String::from_utf8_lossy(&body);
        return Err(format!(
            "身份认证失败（{}）：{}",
            status.as_u16(),
            detail.chars().take(1_000).collect::<String>()
        ));
    }
    if body.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&body).map_err(|_| "Console 返回了无效身份响应".to_owned())
}

fn console_origin(console_url: &str) -> Result<Url, String> {
    let mut url = Url::parse(console_url.trim()).map_err(|_| "Console 地址无效".to_owned())?;
    if url.scheme() != "https" && url.scheme() != "http" {
        return Err("Console 地址只支持 HTTPS；本机开发可以使用 HTTP loopback".to_owned());
    }
    let host = url
        .host_str()
        .ok_or_else(|| "Console 地址缺少主机".to_owned())?;
    if url.scheme() == "http" && !matches!(host, "127.0.0.1" | "localhost" | "::1") {
        return Err("非本机 Console 必须使用 HTTPS".to_owned());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Console 地址不能包含用户名或密码".to_owned());
    }
    if url.query().is_some() || url.fragment().is_some() || !matches!(url.path(), "" | "/") {
        return Err("Console 地址必须是 Origin，不能包含路径、查询参数或片段".to_owned());
    }
    url.set_path("/");
    url.set_query(None);
    url.set_fragment(None);
    Ok(url)
}

fn identity_endpoint(base: &Url, segments: &[&str]) -> Result<Url, String> {
    let mut url = base.clone();
    let mut path = url
        .path_segments_mut()
        .map_err(|_| "Console 地址不能作为 HTTP Origin".to_owned())?;
    path.clear();
    path.extend(segments);
    drop(path);
    Ok(url)
}

#[derive(Default)]
struct DesktopLocalDevState {
    inner: Mutex<LocalDevInner>,
}

#[derive(Default)]
struct LocalDevInner {
    child: Option<std::process::Child>,
    endpoint: Option<String>,
    bearer_token: Option<String>,
    tenant_id: Option<String>,
    user_id: Option<String>,
    device_id: Option<String>,
    autostart_enabled: bool,
    stage_timings_ms: Vec<(String, u64)>,
    last_error: Option<String>,
}

impl Drop for LocalDevInner {
    fn drop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn default_praxis_local_home() -> std::path::PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(std::path::PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join(".praxis-local")
}

/// Locate the native `goose` / `praxis-code` binary for personal machine execution (B02/B03).
fn locate_local_code_binary(home: &std::path::Path) -> Option<std::path::PathBuf> {
    if let Ok(explicit) = std::env::var("PRAXIS_LOCAL_CODE_BIN") {
        let p = std::path::PathBuf::from(explicit.trim());
        if p.is_file() {
            return Some(p);
        }
    }
    let candidates = [
        home.join("bin").join(if cfg!(windows) {
            "praxis-code.exe"
        } else {
            "praxis-code"
        }),
        home.join("bin")
            .join(if cfg!(windows) { "goose.exe" } else { "goose" }),
    ];
    for c in candidates {
        if c.is_file() {
            return Some(c);
        }
    }
    if let Some(bundled) =
        local_service::find_bundled_code_binary(std::env::current_exe().ok().as_deref())
    {
        return Some(bundled);
    }
    let dirs = local_cli::build_search_directories(&[]);
    for name in ["praxis-code", "goose"] {
        if let Some(found) = local_cli::find_command_candidates(name, &dirs, false)
            .into_iter()
            .next()
        {
            return Some(found.resolved_path);
        }
    }
    None
}

async fn probe_real_local_code_health(
    http: &Client,
    endpoint: &str,
    bearer: &str,
) -> Result<Value, String> {
    let resp = http
        .get(format!("{endpoint}/health"))
        .header("authorization", format!("Bearer {bearer}"))
        .send()
        .await
        .map_err(|e| format!("无法连接本机 Praxis Code 服务：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "本机 Praxis Code 健康检查返回 HTTP {}",
            resp.status()
        ));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("解析本机 Praxis Code 健康响应失败：{e}"))?;
    if body.get("status").and_then(Value::as_str) != Some("ok")
        || body.get("service").and_then(Value::as_str) != Some("praxis-code-local")
    {
        return Err("本机端口响应不符合 Praxis Code 协议".into());
    }
    Ok(body)
}

#[tauri::command]
fn desktop_local_probe() -> Result<local_service::LocalInitPlan, String> {
    let home = default_praxis_local_home();
    let prefs = local_cli::CliUserPreferences::default();
    Ok(local_service::build_local_init_plan(
        &home,
        &prefs,
        &[],
        false,
    ))
}

#[tauri::command]
async fn desktop_local_install_code(
    control_http: State<'_, ControlHttp>,
    download_url: String,
    expected_sha256_hex: String,
    signature_b64: String,
    public_key_b64: String,
    version: String,
) -> Result<Value, String> {
    use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
    let parsed = Url::parse(download_url.trim()).map_err(|_| "安装包下载地址无效".to_string())?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("仅支持从受控 HTTP(S) 源下载 Praxis Code 安装包".into());
    }
    let pub_raw = BASE64
        .decode(public_key_b64.trim())
        .map_err(|_| "签名验证公钥 Base64 格式无效".to_string())?;
    let pub_key: [u8; 32] = pub_raw
        .try_into()
        .map_err(|_| "签名验证公钥长度必须为 32 字节".to_string())?;

    let resp = control_http
        .0
        .get(parsed)
        .send()
        .await
        .map_err(|e| format!("下载本机 Praxis Code 失败：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!("下载本机 Praxis Code 返回 HTTP {}", resp.status()));
    }
    let payload = resp
        .bytes()
        .await
        .map_err(|e| format!("读取本机 Praxis Code 安装包失败：{e}"))?;
    let home = default_praxis_local_home();
    let installed_path = local_service::install_verified_code_binary(
        &home,
        &payload,
        &expected_sha256_hex,
        &signature_b64,
        &pub_key,
        &version,
    )?;
    Ok(json!({
        "installed": true,
        "binaryPath": installed_path,
        "version": version,
    }))
}

#[tauri::command]
async fn desktop_local_initialize(
    state: State<'_, DesktopLocalDevState>,
    control_http: State<'_, ControlHttp>,
    tenant_id: String,
    user_id: String,
    device_id: String,
    autostart: bool,
) -> Result<local_service::LocalServiceStatus, String> {
    let home = default_praxis_local_home();
    // 1. Check if an already-spawned local Code process responds to REAL /health (B01/B03).
    let existing = {
        let guard = state
            .inner
            .lock()
            .map_err(|_| "本机开发状态不可用".to_owned())?;
        match (&guard.endpoint, &guard.bearer_token) {
            (Some(ep), Some(tok))
                if guard.tenant_id.as_deref() == Some(tenant_id.as_str())
                    && guard.user_id.as_deref() == Some(user_id.as_str()) =>
            {
                Some((
                    ep.clone(),
                    tok.clone(),
                    guard.autostart_enabled,
                    guard.stage_timings_ms.clone(),
                ))
            }
            _ => None,
        }
    };
    if let Some((ep, tok, auto, timings)) = existing {
        if probe_real_local_code_health(&control_http.0, &ep, &tok)
            .await
            .is_ok()
        {
            return Ok(local_service::LocalServiceStatus {
                initialized: true,
                running: true,
                loopback_endpoint: Some(ep),
                tenant_id: Some(tenant_id),
                user_id: Some(user_id),
                autostart_enabled: auto,
                service_manager: local_service_manager_name().into(),
                last_error: None,
                stage_timings_ms: timings,
            });
        }
    }

    // J05/B03: Cross-process single-instance reuse — if a background `goose local-serve`
    // instance for this user is already healthy (via `<home>/local-service.lock.json` + token),
    // reattach to it instead of spawning a second instance.
    let lock_file = home.join("local-service.lock.json");
    let existing_token_file = home.join("local-service.token");
    if let (Ok(lock_raw), Ok(tok_raw)) = (
        std::fs::read_to_string(&lock_file),
        std::fs::read_to_string(&existing_token_file),
    ) {
        let tok = tok_raw.trim().to_string();
        if let Ok(lock_val) = serde_json::from_str::<Value>(&lock_raw) {
            if let Some(ep) = lock_val.get("endpoint").and_then(Value::as_str) {
                if !tok.is_empty()
                    && probe_real_local_code_health(&control_http.0, ep, &tok)
                        .await
                        .is_ok()
                {
                    let mut guard = state
                        .inner
                        .lock()
                        .map_err(|_| "本机开发状态不可用".to_owned())?;
                    guard.endpoint = Some(ep.to_string());
                    guard.bearer_token = Some(tok);
                    guard.tenant_id = Some(tenant_id.clone());
                    guard.user_id = Some(user_id.clone());
                    guard.device_id = Some(device_id);
                    guard.autostart_enabled = autostart;
                    guard.stage_timings_ms = vec![("reattach_existing_instance".into(), 0)];
                    guard.last_error = None;
                    return Ok(local_service::LocalServiceStatus {
                        initialized: true,
                        running: true,
                        loopback_endpoint: Some(ep.to_string()),
                        tenant_id: Some(tenant_id),
                        user_id: Some(user_id),
                        autostart_enabled: autostart,
                        service_manager: local_service_manager_name().into(),
                        last_error: None,
                        stage_timings_ms: vec![("reattach_existing_instance".into(), 0)],
                    });
                }
            }
        }
    }

    let mut timings = Vec::new();
    let t0 = Instant::now();
    let code_bin = locate_local_code_binary(&home).ok_or_else(|| {
        "未找到本机 Praxis Code 可执行文件（请设置 PRAXIS_LOCAL_CODE_BIN 或安装 goose/praxis-code）".to_string()
    })?;
    timings.push(("locate_code_binary".into(), t0.elapsed().as_millis() as u64));

    let t1 = Instant::now();
    // Reserve a free loopback port, then immediately drop the listener so `goose local-serve` binds it.
    let free_port = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|e| format!("分配本机端口失败：{e}"))?
        .local_addr()
        .map_err(|e| format!("读取本机端口失败：{e}"))?
        .port();
    let (session_meta, tmp_listener) =
        local_service::LocalLoopbackSession::bind(&tenant_id, &user_id)?;
    drop(tmp_listener);
    let bearer_token = session_meta.bearer_token;

    let mut tx = local_service::InstallTransaction::default();
    let token_file = home.join("local-service.token");
    tx.write_file(&token_file, bearer_token.as_bytes())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&token_file, std::fs::Permissions::from_mode(0o600));
    }
    tx.write_file(
        &home.join("version.txt"),
        env!("CARGO_PKG_VERSION").as_bytes(),
    )?;
    let manifest_path = match std::env::consts::OS {
        "macos" => {
            let p = home.join("io.domainry.praxis.local.plist");
            let plist = local_service::render_macos_launch_agent_plist(&code_bin, &home, autostart);
            tx.write_file(&p, plist.as_bytes())?;
            p
        }
        "windows" => {
            let p = home.join("install-windows-local.ps1");
            let ps1 =
                local_service::render_windows_user_service_script(&code_bin, &home, autostart);
            tx.write_file(&p, ps1.as_bytes())?;
            p
        }
        _ => {
            let p = home.join("praxis-local.service");
            let unit = local_service::render_linux_user_service_unit(&code_bin, &home);
            tx.write_file(&p, unit.as_bytes())?;
            p
        }
    };
    tx.commit();
    // B04/B05/B06: Execute OS-native user service registration when autostart is enabled.
    if autostart {
        let (prog, args) = local_service::os_service_register_command(&manifest_path);
        let _ = Command::new(&prog)
            .args(&args)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
    }
    // B10: Best-effort store local bearer token reference in OS secure store (Keychain/CredMan/SecretService).
    let secure_account = format!("{}:{}", tenant_id.trim(), user_id.trim());
    let (store_prog, store_args) = local_service::os_secure_store_command(&secure_account, false);
    let _ = Command::new(&store_prog)
        .args(&store_args)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();
    timings.push((
        "prepare_service_config".into(),
        t1.elapsed().as_millis() as u64,
    ));

    // 2. Spawn the REAL `praxis-code local-serve` process and wait for REAL /health OK (B03).
    let t2 = Instant::now();
    let mut child = Command::new(&code_bin)
        .args([
            "local-serve",
            "--port",
            &free_port.to_string(),
            "--token-file",
            &token_file.to_string_lossy(),
            "--data-dir",
            &home.to_string_lossy(),
            "--tenant-id",
            tenant_id.trim(),
            "--user-id",
            user_id.trim(),
            "--device-id",
            device_id.trim(),
        ])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("启动本机 Praxis Code 进程失败：{e}"))?;

    let endpoint = format!("http://127.0.0.1:{free_port}");
    let deadline = Instant::now() + Duration::from_secs(10);
    let mut ready = false;
    let mut last_err = String::new();
    while Instant::now() < deadline {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!("本机 Praxis Code 进程启动后立即退出（{status}）"));
        }
        match probe_real_local_code_health(&control_http.0, &endpoint, &bearer_token).await {
            Ok(_) => {
                ready = true;
                break;
            }
            Err(e) => {
                last_err = e;
                tokio::time::sleep(Duration::from_millis(80)).await;
            }
        }
    }
    if !ready {
        let _ = child.kill();
        let _ = child.wait();
        return Err(format!("本机 Praxis Code 健康检查超时：{last_err}"));
    }
    timings.push((
        "start_and_health_check".into(),
        t2.elapsed().as_millis() as u64,
    ));

    {
        let mut guard = state
            .inner
            .lock()
            .map_err(|_| "本机开发状态不可用".to_owned())?;
        if let Some(mut old) = guard.child.take() {
            let _ = old.kill();
            let _ = old.wait();
        }
        guard.child = Some(child);
        guard.endpoint = Some(endpoint.clone());
        guard.bearer_token = Some(bearer_token);
        guard.tenant_id = Some(tenant_id.clone());
        guard.user_id = Some(user_id.clone());
        guard.device_id = Some(device_id);
        guard.autostart_enabled = autostart;
        guard.stage_timings_ms = timings.clone();
        guard.last_error = None;
    }

    Ok(local_service::LocalServiceStatus {
        initialized: true,
        running: true,
        loopback_endpoint: Some(endpoint),
        tenant_id: Some(tenant_id),
        user_id: Some(user_id),
        autostart_enabled: autostart,
        service_manager: local_service_manager_name().into(),
        last_error: None,
        stage_timings_ms: timings,
    })
}

#[tauri::command]
fn desktop_project_directory(
    state: State<'_, DesktopLocalDevState>,
    name: Option<String>,
) -> Result<Value, String> {
    let guard = state.inner.lock().map_err(|_| "本机开发状态不可用")?;
    let path = projects::base(guard.tenant_id.as_deref(), guard.user_id.as_deref())?;
    let error = name
        .as_deref()
        .and_then(|n| projects::validate(&path, n).err());
    Ok(serde_json::json!({"path":path, "valid":error.is_none(), "error":error}))
}

#[tauri::command]
async fn desktop_pick_projects(
    create: Option<String>,
    state: State<'_, DesktopLocalDevState>,
    control_http: State<'_, ControlHttp>,
) -> Result<Vec<String>, String> {
    // Bind the dialog to the service that opened it, even if the user logs
    // out while the native file panel is visible.
    let service = || {
        let guard = state.inner.lock().map_err(|_| "本机开发状态不可用")?;
        Ok::<_, String>((
            guard.endpoint.clone().ok_or("本机服务未启动")?,
            guard.bearer_token.clone().ok_or("本机服务未授权")?,
            guard.tenant_id.clone(),
            guard.user_id.clone(),
        ))
    };
    let identity = service()?;
    let paths = if let Some(requested) = create {
        let base = projects::base(identity.2.as_deref(), identity.3.as_deref())?;
        vec![projects::create(&base, std::path::Path::new(&requested))?]
    } else {
        let Some(folders) = rfd::AsyncFileDialog::new()
            .set_title("选择项目文件夹")
            .pick_folders()
            .await
        else {
            return Ok(Vec::new());
        };
        folders
            .iter()
            .map(|f| f.path().canonicalize().map_err(|_| "所选目录不可用"))
            .collect::<Result<Vec<_>, _>>()?
    };
    if service()? != identity {
        return Err("账号已变化，请重新选择".into());
    }
    let response = control_http
        .0
        .put(format!("{}/v1/local/projects/picked", identity.0))
        .bearer_auth(identity.1)
        .json(&paths)
        .send()
        .await
        .map_err(|_| "本机项目服务不可用")?;
    let data: Value = response.json().await.map_err(|_| "项目服务响应无效")?;
    serde_json::from_value(data["selected"].clone())
        .map_err(|_| data["error"].as_str().unwrap_or("项目授权失败").to_owned())
}

#[tauri::command]
async fn desktop_local_code_request(
    state: State<'_, DesktopLocalDevState>,
    control_http: State<'_, ControlHttp>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, String> {
    if !path.starts_with("/health") && !path.starts_with("/v1/local/") {
        return Err("仅允许访问本机 Praxis Code 的受控本地接口".into());
    }
    let (endpoint, bearer) = {
        let guard = state
            .inner
            .lock()
            .map_err(|_| "本机开发状态不可用".to_owned())?;
        (
            guard
                .endpoint
                .clone()
                .ok_or_else(|| "本机 Praxis Code 服务尚未启动，请先点击初始化本机".to_string())?,
            guard
                .bearer_token
                .clone()
                .ok_or_else(|| "缺少本机服务访问凭据".to_string())?,
        )
    };
    let url = format!("{endpoint}{path}");
    let req_builder = match method.to_ascii_uppercase().as_str() {
        "GET" => control_http.0.get(&url),
        "POST" => {
            let b = control_http.0.post(&url);
            if let Some(payload) = body {
                b.json(&payload)
            } else {
                b
            }
        }
        _ => return Err(format!("不支持的本机请求方法：{method}")),
    };
    let resp = req_builder
        .header("authorization", format!("Bearer {bearer}"))
        .send()
        .await
        .map_err(|e| format!("本机 Praxis Code 请求失败：{e}"))?;
    let status = resp.status();
    let payload: Value = resp
        .json()
        .await
        .unwrap_or_else(|_| json!({ "error": format!("HTTP {status}") }));
    if !status.is_success() {
        let msg = payload
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("本机 Praxis Code 拒绝了请求");
        return Err(msg.to_string());
    }
    Ok(payload)
}

#[tauri::command]
async fn desktop_local_lifecycle(
    state: State<'_, DesktopLocalDevState>,
    control_http: State<'_, ControlHttp>,
    action: String,
) -> Result<Value, String> {
    let home = default_praxis_local_home();
    match action.as_str() {
        "status" | "health" => {
            let (ep, tok, auto, timings, last_err) = {
                let guard = state
                    .inner
                    .lock()
                    .map_err(|_| "本机开发状态不可用".to_owned())?;
                (
                    guard.endpoint.clone(),
                    guard.bearer_token.clone(),
                    guard.autostart_enabled,
                    guard.stage_timings_ms.clone(),
                    guard.last_error.clone(),
                )
            };
            let health = match (ep.as_deref(), tok.as_deref()) {
                (Some(e), Some(t)) => probe_real_local_code_health(&control_http.0, e, t)
                    .await
                    .ok(),
                _ => None,
            };
            Ok(json!({
                "initialized": home.join("version.txt").exists(),
                "running": health.is_some(),
                "health": health,
                "endpoint": ep,
                "autostartEnabled": auto,
                "serviceManager": local_service_manager_name(),
                "stageTimingsMs": timings,
                "lastError": last_err,
            }))
        }
        "stop" => {
            let mut guard = state
                .inner
                .lock()
                .map_err(|_| "本机开发状态不可用".to_owned())?;
            if let Some(mut child) = guard.child.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
            guard.endpoint = None;
            guard.bearer_token = None;
            Ok(json!({ "stopped": true }))
        }
        "uninstall" => {
            let secure_account = {
                let mut guard = state
                    .inner
                    .lock()
                    .map_err(|_| "本机开发状态不可用".to_owned())?;
                if let Some(mut child) = guard.child.take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
                guard.endpoint = None;
                guard.bearer_token = None;
                match (&guard.tenant_id, &guard.user_id) {
                    (Some(t), Some(u)) => Some(format!("{t}:{u}")),
                    _ => None,
                }
            };
            // B04/B05/B06/B10: Unregister OS-native background user service and clear OS secure store.
            let manifest_path = match std::env::consts::OS {
                "macos" => home.join("io.domainry.praxis.local.plist"),
                "windows" => home.join("install-windows-local.ps1"),
                _ => home.join("praxis-local.service"),
            };
            let (unreg_prog, unreg_args) =
                local_service::os_service_unregister_command(&manifest_path);
            let _ = Command::new(&unreg_prog)
                .args(&unreg_args)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status();
            if let Some(acc) = secure_account {
                let (del_prog, del_args) = local_service::os_secure_store_command(&acc, true);
                let _ = Command::new(&del_prog)
                    .args(&del_args)
                    .stdin(std::process::Stdio::null())
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status();
            }
            let _ = std::fs::remove_file(home.join("local-service.token"));
            let removed = local_service::uninstall_praxis_local_files(&home)?;
            Ok(json!({
                "uninstalled": true,
                "removedCount": removed.len(),
                "preservedUserData": true,
            }))
        }
        "diagnostics" => {
            let timings = state
                .inner
                .lock()
                .map(|g| g.stage_timings_ms.clone())
                .unwrap_or_default();
            let plan = local_service::build_local_init_plan(
                &home,
                &local_cli::CliUserPreferences::default(),
                &[],
                false,
            );
            let diag = local_service::collect_redacted_diagnostics(&plan, timings);
            serde_json::to_value(diag).map_err(|e| e.to_string())
        }
        _ => Err(format!("不支持的本机服务操作：{action}")),
    }
}

fn local_service_manager_name() -> &'static str {
    match std::env::consts::OS {
        "macos" => "macOS LaunchAgent",
        "windows" => "Windows Scheduled Task",
        _ => "Linux systemd --user",
    }
}

fn main() {
    tauri::Builder::default()
        .manage(DesktopIdentityState::default())
        .manage(ControlHttp::new().expect("failed to initialize Control HTTP client"))
        .manage(DesktopCodexOAuthState::default())
        .manage(DesktopRelayState::new().expect("failed to initialize secure desktop Relay state"))
        .manage(DesktopLocalDevState::default())
        .manage(terminal::Terminals::default())
        .invoke_handler(tauri::generate_handler![
            desktop_control_session,
            desktop_control_request,
            desktop_plugin_catalog,
            desktop_identity_login,
            desktop_identity_refresh,
            desktop_identity_verify,
            desktop_identity_logout,
            desktop_open_codex_device_login,
            desktop_codex_oauth_start,
            desktop_codex_oauth_complete,
            desktop_codex_oauth_cancel,
            desktop_local_probe,
            desktop_local_install_code,
            desktop_local_initialize,
            desktop_local_code_request,
            desktop_project_directory,
            projects::desktop_reveal_project,
            desktop_pick_projects,
            desktop_local_lifecycle,
            terminal::terminal_open,
            terminal::terminal_control,
            relay::desktop_relay_proof_key_thumbprint,
            relay::desktop_relay_request,
            relay::desktop_relay_cancel
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Praxis Code");
}

#[cfg(test)]
mod tests {
    use super::{
        accept_codex_oauth_callback, read_codex_oauth_callback, validate_codex_authorization_url,
    };
    use std::io::Write;
    use std::net::{TcpListener, TcpStream};
    use std::sync::{Arc, Mutex};

    #[test]
    fn only_refused_connections_allow_login_retry() {
        use std::io::{Error, ErrorKind};
        assert!(super::connection_refused(&Error::from(
            ErrorKind::ConnectionRefused
        )));
        for kind in [
            ErrorKind::ConnectionReset,
            ErrorKind::TimedOut,
            ErrorKind::BrokenPipe,
        ] {
            assert!(!super::connection_refused(&Error::from(kind)));
        }
    }

    #[test]
    fn refused_loopback_only_signals_retry_for_password_login() {
        let address = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap();
        let client = super::IdentityClient {
            http: reqwest::Client::builder().no_proxy().build().unwrap(),
            cookies: Arc::new(reqwest::cookie::Jar::default()),
        };
        tauri::async_runtime::block_on(async {
            for path in ["login", "refresh", "verify"] {
                let url =
                    reqwest::Url::parse(&format!("http://{address}/api/auth/{path}")).unwrap();
                let error =
                    super::identity_request(client.clone(), url, serde_json::json!({}), None)
                        .await
                        .unwrap_err();
                assert_eq!(
                    error == "local_login_connection_refused",
                    path == "login",
                    "{error}"
                );
            }
        });
    }

    #[test]
    fn refresh_only_uses_existing_origin_and_applicable_cookies() {
        let state = super::DesktopIdentityState::default();
        let origin = "https://console.example.test";
        assert!(state.refresh_client(origin).is_err());
        assert!(state.clients.lock().unwrap().is_empty());
        let (base, client) = state.client(origin).unwrap();
        assert!(state.refresh_client(origin).is_err());
        client.cookies.add_cookie_str("test=a; Path=/other", &base);
        assert!(state.refresh_client(origin).is_err());
        client
            .cookies
            .add_cookie_str("test=b; Path=/api/auth; HttpOnly", &base);
        assert!(state.refresh_client(origin).is_ok());
        assert!(state.refresh_client("https://other.example.test").is_err());
        state.remove(origin).unwrap();
        assert!(state.refresh_client(origin).is_err());
    }

    #[test]
    fn codex_authorization_requires_openai_loopback_callback() {
        assert!(validate_codex_authorization_url(
            "https://auth.openai.com/oauth/authorize?redirect_uri=http%3A%2F%2F127.0.0.1%3A1455%2Fauth%2Fcallback&state=state-1"
        )
        .is_ok());
        assert!(validate_codex_authorization_url(
            "https://auth.openai.com/oauth/authorize?redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&state=state-1"
        )
        .is_err());
        assert!(validate_codex_authorization_url(
            "https://example.com/oauth/authorize?redirect_uri=http%3A%2F%2F127.0.0.1%3A1455%2Fauth%2Fcallback&state=state-1"
        )
        .is_err());
    }

    #[test]
    fn codex_requires_one_nonempty_challenge_state() {
        let base = "https://auth.openai.com/oauth/authorize?redirect_uri=http%3A%2F%2F127.0.0.1%3A1455%2Fauth%2Fcallback";
        for suffix in ["", "&state=", "&state=one&state=two"] {
            assert!(validate_codex_authorization_url(&format!("{base}{suffix}")).is_err());
        }
        assert_eq!(
            validate_codex_authorization_url(&format!("{base}&state=a%2Bb")).unwrap(),
            "a+b"
        );
    }

    #[test]
    fn codex_explicit_denial_reaches_the_matching_attempt() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let mut client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        client.write_all(b"GET /auth/callback?error=access_denied&state=a%2Bb HTTP/1.1\r\nHost: 127.0.0.1:1455\r\n\r\n").unwrap();
        let (mut stream, _) = listener.accept().unwrap();
        assert_eq!(
            read_codex_oauth_callback(&mut stream, "a+b")
                .ok()
                .as_deref(),
            Some("error=access_denied&state=a%2Bb")
        );
    }

    #[test]
    fn codex_callback_reader_returns_only_the_raw_query() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let address = listener.local_addr().unwrap();
        let sender = std::thread::spawn(move || {
            let mut stream = TcpStream::connect(address).unwrap();
            stream
                .write_all(
                    b"GET /auth/callback?code=code-1&state=state-1 HTTP/1.1\r\nHost: 127.0.0.1:1455\r\n\r\n",
                )
                .unwrap();
        });
        let (mut stream, _) = listener.accept().unwrap();

        let query = read_codex_oauth_callback(&mut stream, "state-1")
            .ok()
            .unwrap();

        sender.join().unwrap();
        assert_eq!(query, "code=code-1&state=state-1");
    }

    #[test]
    fn codex_callback_listener_ignores_preconnect_favicon_and_stale_challenges() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let address = listener.local_addr().unwrap();
        listener.set_nonblocking(true).unwrap();
        let sender = std::thread::spawn(move || {
            let _preconnect = TcpStream::connect(address).unwrap();
            drop(_preconnect);
            let mut favicon = TcpStream::connect(address).unwrap();
            favicon
                .write_all(b"GET /favicon.ico HTTP/1.1\r\nHost: 127.0.0.1:1455\r\n\r\n")
                .unwrap();
            for query in [
                "code=old&state=state-1",
                "code=no-state",
                "state=state-2",
                "code=old&state=state-2&state=state-1",
                "code=old&error=denied&state=state-2",
            ] {
                let mut late = TcpStream::connect(address).unwrap();
                write!(
                    late,
                    "GET /auth/callback?{query} HTTP/1.1\r\nHost: 127.0.0.1:1455\r\n\r\n"
                )
                .unwrap();
            }
            let mut callback = TcpStream::connect(address).unwrap();
            callback
                .write_all(
                    b"GET /auth/callback?code=code-2&state=state-2&scope=openid HTTP/1.1\r\nHost: 127.0.0.1:1455\r\n\r\n",
                )
                .unwrap();
        });
        let active = Arc::new(Mutex::new(Some(super::OAuthAttempt {
            id: "test".into(),
            listener,
            pending: None,
        })));
        let query = accept_codex_oauth_callback(active, "test", "state-2").unwrap();
        sender.join().unwrap();
        assert_eq!(query, "code=code-2&state=state-2&scope=openid");
    }
    #[test]
    fn cancel_releases_listener_and_stale_callbacks_cannot_cancel_retry() {
        let state = super::DesktopCodexOAuthState::default();
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let address = listener.local_addr().unwrap();
        *state.active.lock().unwrap() = Some(super::OAuthAttempt {
            id: "current".into(),
            listener,
            pending: None,
        });
        assert!(state.take("old").is_none());
        assert!(accept_codex_oauth_callback(state.active.clone(), "old", "state-1").is_err());
        assert!(state.take("current").is_some());
        TcpListener::bind(address).unwrap();
    }
}
