use std::{collections::HashMap, sync::Mutex, time::Duration};

use reqwest::{redirect::Policy, Client, Url};
use serde_json::{json, Value};
use tauri::State;

const MAX_IDENTITY_RESPONSE_BYTES: usize = 256 * 1024;

#[derive(Default)]
struct DesktopIdentityState {
    clients: Mutex<HashMap<String, Client>>,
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
        .invoke_handler(tauri::generate_handler![
            desktop_identity_login,
            desktop_identity_refresh,
            desktop_identity_verify,
            desktop_identity_logout
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Domainry Code");
}
