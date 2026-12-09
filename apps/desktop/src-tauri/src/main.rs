use std::{
    collections::HashMap,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

use reqwest::{redirect::Policy, Client, Url};
use serde_json::{json, Value};
use tauri::State;

mod relay;

use relay::DesktopRelayState;

const MAX_IDENTITY_RESPONSE_BYTES: usize = 256 * 1024;
const MAX_OAUTH_CALLBACK_REQUEST_BYTES: usize = 16 * 1024;
const OAUTH_CALLBACK_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Default)]
struct DesktopIdentityState {
    clients: Mutex<HashMap<String, Client>>,
}

#[derive(Default)]
struct DesktopCodexOAuthState {
    active: Arc<AtomicBool>,
    pending: Arc<Mutex<Option<TcpStream>>>,
}

impl DesktopIdentityState {
    fn client(&self, console_url: &str) -> Result<(Url, Client), String> {
        let base = console_origin(console_url)?;
        let key = base.as_str().to_owned();
        let mut clients = self
            .clients
            .lock()
            .map_err(|_| "桌面身份会话状态不可用".to_owned())?;
        if let Some(client) = clients.get(&key) {
            return Ok((base, client.clone()));
        }
        let client = Client::builder()
            .cookie_store(true)
            .redirect(Policy::none())
            .timeout(Duration::from_secs(20))
            .user_agent("Domainry-Code-Desktop/0.1")
            .build()
            .map_err(|error| format!("无法创建桌面身份会话：{error}"))?;
        clients.insert(key, client.clone());
        Ok((base, client))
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
    let (base, client) = state.client(&console_url)?;
    identity_request(
        client,
        identity_endpoint(&base, &["api", "auth", "refresh"])?,
        json!({}),
        None,
    )
    .await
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
) -> Result<String, String> {
    validate_codex_authorization_url(&authorization_url)?;
    state
        .active
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "已有 Codex 登录正在进行".to_owned())?;
    let listener = match TcpListener::bind(("127.0.0.1", 1455)) {
        Ok(listener) => listener,
        Err(error) => {
            state.active.store(false, Ordering::Release);
            return Err(format!("无法监听 Codex OAuth 回调端口 1455：{error}"));
        }
    };
    if let Err(error) = listener.set_nonblocking(true) {
        state.active.store(false, Ordering::Release);
        return Err(format!("无法配置 Codex OAuth 回调监听器：{error}"));
    }
    if let Err(error) = open_default_browser(&authorization_url) {
        state.active.store(false, Ordering::Release);
        return Err(error);
    }

    let pending = Arc::clone(&state.pending);
    let active = Arc::clone(&state.active);
    let result = tauri::async_runtime::spawn_blocking(move || {
        let result = accept_codex_oauth_callback(listener, pending);
        if result.is_err() {
            active.store(false, Ordering::Release);
        }
        result
    })
    .await;
    match result {
        Ok(result) => result,
        Err(error) => {
            state.active.store(false, Ordering::Release);
            Err(format!("Codex OAuth 回调任务失败：{error}"))
        }
    }
}

#[tauri::command]
fn desktop_codex_oauth_complete(
    state: State<'_, DesktopCodexOAuthState>,
    html: String,
    success: bool,
) -> Result<(), String> {
    let mut stream = state
        .pending
        .lock()
        .map_err(|_| "Codex OAuth 回调状态不可用".to_owned())?
        .take()
        .ok_or_else(|| "没有等待响应的 Codex OAuth 回调".to_owned())?;
    let status = if success { "200 OK" } else { "502 Bad Gateway" };
    let body = if success {
        html
    } else {
        format!(
            "<!doctype html><meta charset=\"utf-8\"><title>Domainry Code 登录失败</title><h1>Codex 登录失败</h1><p>{}</p>",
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
    state.active.store(false, Ordering::Release);
    result
}

fn validate_codex_authorization_url(value: &str) -> Result<(), String> {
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
    let callback = url
        .query_pairs()
        .find_map(|(key, value)| (key == "redirect_uri").then(|| value.into_owned()));
    if callback.as_deref() != Some("http://127.0.0.1:1455/auth/callback") {
        return Err("Codex OAuth 授权地址包含非预期回调".to_owned());
    }
    Ok(())
}

fn accept_codex_oauth_callback(
    listener: TcpListener,
    pending: Arc<Mutex<Option<TcpStream>>>,
) -> Result<String, String> {
    let deadline = Instant::now() + OAUTH_CALLBACK_TIMEOUT;
    loop {
        if Instant::now() >= deadline {
            return Err("等待 Codex OAuth 回调超时".to_owned());
        }
        match listener.accept() {
            Ok((mut stream, peer)) => {
                if !peer.ip().is_loopback() {
                    continue;
                }
                stream
                    .set_read_timeout(Some(Duration::from_secs(5)))
                    .map_err(|error| format!("无法配置 Codex OAuth 回调连接：{error}"))?;
                let raw_query = read_codex_oauth_callback(&mut stream)?;
                *pending
                    .lock()
                    .map_err(|_| "Codex OAuth 回调状态不可用".to_owned())? = Some(stream);
                return Ok(raw_query);
            }
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(error) => return Err(format!("接收 Codex OAuth 回调失败：{error}")),
        }
    }
}

fn read_codex_oauth_callback(stream: &mut TcpStream) -> Result<String, String> {
    let mut request = Vec::new();
    let mut buffer = [0_u8; 1024];
    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
        let read = stream
            .read(&mut buffer)
            .map_err(|error| format!("读取 Codex OAuth 回调失败：{error}"))?;
        if read == 0 {
            return Err("Codex OAuth 回调连接提前关闭".to_owned());
        }
        request.extend_from_slice(&buffer[..read]);
        if request.len() > MAX_OAUTH_CALLBACK_REQUEST_BYTES {
            return Err("Codex OAuth 回调请求超过大小限制".to_owned());
        }
    }
    let request =
        std::str::from_utf8(&request).map_err(|_| "Codex OAuth 回调不是有效文本".to_owned())?;
    let request_line = request
        .lines()
        .next()
        .ok_or_else(|| "Codex OAuth 回调缺少请求行".to_owned())?;
    let mut parts = request_line.split_whitespace();
    let method = parts.next();
    let target = parts.next();
    let version = parts.next();
    if method != Some("GET") || version != Some("HTTP/1.1") || parts.next().is_some() {
        return Err("Codex OAuth 回调请求行无效".to_owned());
    }
    let target = target.ok_or_else(|| "Codex OAuth 回调缺少地址".to_owned())?;
    let url = Url::parse(&format!("http://localhost{target}"))
        .map_err(|_| "Codex OAuth 回调地址无效".to_owned())?;
    if url.path() != "/auth/callback" {
        return Err("Codex OAuth 回调路径无效".to_owned());
    }
    url.query()
        .filter(|query| !query.is_empty())
        .map(str::to_owned)
        .ok_or_else(|| "Codex OAuth 回调缺少查询参数".to_owned())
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

async fn identity_request(
    client: Client,
    url: Url,
    input: Value,
    session: Option<(&str, &str)>,
) -> Result<Value, String> {
    let mut request = client
        .post(url)
        .header("accept", "application/json")
        .header("x-domainry-product-surface", "engineer_workspace")
        .json(&input);
    if let Some((access_token, tenant_id)) = session {
        request = request
            .bearer_auth(access_token)
            .header("x-tenant-id", tenant_id);
    }
    let response = request
        .send()
        .await
        .map_err(|error| format!("Console 身份请求失败：{error}"))?;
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

fn main() {
    tauri::Builder::default()
        .manage(DesktopIdentityState::default())
        .manage(DesktopCodexOAuthState::default())
        .manage(DesktopRelayState::new().expect("failed to initialize secure desktop Relay state"))
        .invoke_handler(tauri::generate_handler![
            desktop_identity_login,
            desktop_identity_refresh,
            desktop_identity_verify,
            desktop_identity_logout,
            desktop_codex_oauth_start,
            desktop_codex_oauth_complete,
            relay::desktop_relay_proof_key_thumbprint,
            relay::desktop_relay_request,
            relay::desktop_relay_cancel
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Domainry Code");
}

#[cfg(test)]
mod tests {
    use super::{read_codex_oauth_callback, validate_codex_authorization_url};
    use std::io::Write;
    use std::net::{TcpListener, TcpStream};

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

        let query = read_codex_oauth_callback(&mut stream).unwrap();

        sender.join().unwrap();
        assert_eq!(query, "code=code-1&state=state-1");
    }
}
