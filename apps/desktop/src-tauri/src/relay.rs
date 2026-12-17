use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use base64::{engine::general_purpose, Engine as _};
use ed25519_dalek::{Signer, SigningKey};
use futures_util::StreamExt;
use rand_core::{OsRng, RngCore};
use reqwest::{
    header::{HeaderValue, ACCEPT, AUTHORIZATION, CONTENT_TYPE},
    redirect::Policy,
    Client, Url,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{ipc::Channel, State};
use tokio::{sync::oneshot, task::AbortHandle};
use zeroize::Zeroizing;

const MAX_ACTIVE_REQUESTS: usize = 32;
const MAX_CONNECTION_TICKET_BYTES: usize = 16 * 1024;
const MAX_SEALED_REQUEST_BYTES: usize = 6 * 1024 * 1024;
const MAX_RELAY_STREAM_BYTES: usize = 64 * 1024 * 1024;
const MAX_IPC_CHUNK_BYTES: usize = 256 * 1024;

pub(crate) struct DesktopRelayState {
    client: Client,
    signing_key: SigningKey,
    requests: Arc<Mutex<HashMap<String, AbortHandle>>>,
}

impl DesktopRelayState {
    pub(crate) fn new() -> Result<Self, String> {
        let client = Client::builder()
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(10))
            .user_agent("Praxis-Code-Desktop/0.2")
            .build()
            .map_err(|_| "无法初始化桌面 Relay 网络客户端".to_owned())?;
        Ok(Self {
            client,
            signing_key: SigningKey::generate(&mut OsRng),
            requests: Arc::default(),
        })
    }

    fn proof_key_thumbprint(&self) -> String {
        let public_key = general_purpose::URL_SAFE_NO_PAD.encode(self.signing_key.verifying_key());
        let canonical = format!(r#"{{"crv":"Ed25519","kty":"OKP","x":"{public_key}"}}"#);
        general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(canonical.as_bytes()))
    }

    fn connection_proof(&self, endpoint: &str, ticket: &str) -> Result<String, String> {
        let public_key = general_purpose::URL_SAFE_NO_PAD.encode(self.signing_key.verifying_key());
        let header = serde_json::json!({
            "alg": "EdDSA",
            "typ": "dpop+jwt",
            "jwk": { "kty": "OKP", "crv": "Ed25519", "x": public_key },
        });
        let issued_at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| "系统时间无效，无法创建 Relay 连接证明".to_owned())?
            .as_secs();
        let mut nonce = [0_u8; 18];
        OsRng.fill_bytes(&mut nonce);
        let payload = serde_json::json!({
            "htm": "POST",
            "htu": endpoint,
            "iat": issued_at,
            "jti": general_purpose::URL_SAFE_NO_PAD.encode(nonce),
            "ath": general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(ticket.as_bytes())),
        });
        let header = general_purpose::URL_SAFE_NO_PAD
            .encode(serde_json::to_vec(&header).map_err(|_| "无法编码 Relay 连接证明".to_owned())?);
        let payload = general_purpose::URL_SAFE_NO_PAD.encode(
            serde_json::to_vec(&payload).map_err(|_| "无法编码 Relay 连接证明".to_owned())?,
        );
        let signing_input = format!("{header}.{payload}");
        let signature = self.signing_key.sign(signing_input.as_bytes());
        Ok(format!(
            "{signing_input}.{}",
            general_purpose::URL_SAFE_NO_PAD.encode(signature.to_bytes())
        ))
    }
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub(crate) enum RelayStreamEvent {
    Head { status: u16, content_type: String },
    Chunk { data: String },
    End,
    Error { reason: String },
}

struct ActiveRelayRequest {
    request_id: String,
    requests: Arc<Mutex<HashMap<String, AbortHandle>>>,
}

impl Drop for ActiveRelayRequest {
    fn drop(&mut self) {
        if let Ok(mut requests) = self.requests.lock() {
            requests.remove(&self.request_id);
        }
    }
}

#[tauri::command]
pub(crate) fn desktop_relay_proof_key_thumbprint(state: State<'_, DesktopRelayState>) -> String {
    state.proof_key_thumbprint()
}

#[tauri::command]
pub(crate) fn desktop_relay_request(
    state: State<'_, DesktopRelayState>,
    request_id: String,
    endpoint: String,
    connection_ticket: String,
    body: String,
    on_event: Channel<RelayStreamEvent>,
) -> Result<(), String> {
    validate_identifier(&request_id, 128, "Relay request ID")?;
    let endpoint = validate_relay_endpoint(&endpoint)?;
    validate_ticket(&connection_ticket)?;
    let ticket = Zeroizing::new(connection_ticket);
    let body = general_purpose::STANDARD
        .decode(body)
        .map_err(|_| "Relay 请求密文不是有效 Base64".to_owned())?;
    if !(36..=MAX_SEALED_REQUEST_BYTES).contains(&body.len()) {
        return Err("Relay 请求密文大小无效".to_owned());
    }
    let proof = state.connection_proof(endpoint.as_str(), ticket.as_str())?;
    let client = state.client.clone();
    let requests = Arc::clone(&state.requests);
    let task_request_id = request_id.clone();
    let (start, ready) = oneshot::channel();
    let task = tauri::async_runtime::spawn(async move {
        if ready.await.is_err() {
            return;
        }
        let _active = ActiveRelayRequest {
            request_id: task_request_id,
            requests,
        };
        if let Err(reason) =
            stream_relay_response(client, endpoint, ticket, proof, body, &on_event).await
        {
            let _ = on_event.send(RelayStreamEvent::Error { reason });
        }
    });
    {
        let mut active = state
            .requests
            .lock()
            .map_err(|_| "桌面 Relay 请求状态不可用".to_owned())?;
        if active.len() >= MAX_ACTIVE_REQUESTS {
            task.abort();
            return Err("桌面 Relay 并发请求已达到上限".to_owned());
        }
        if active.contains_key(&request_id) {
            task.abort();
            return Err("Relay request ID 已被使用".to_owned());
        }
        active.insert(request_id.clone(), task.inner().abort_handle());
    }
    if start.send(()).is_err() {
        if let Ok(mut active) = state.requests.lock() {
            active.remove(&request_id);
        }
        task.abort();
        return Err("无法启动桌面 Relay 请求".to_owned());
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn desktop_relay_cancel(
    state: State<'_, DesktopRelayState>,
    request_id: String,
) -> Result<(), String> {
    validate_identifier(&request_id, 128, "Relay request ID")?;
    let request = state
        .requests
        .lock()
        .map_err(|_| "桌面 Relay 请求状态不可用".to_owned())?
        .remove(&request_id);
    if let Some(request) = request {
        request.abort();
    }
    Ok(())
}

async fn stream_relay_response(
    client: Client,
    endpoint: Url,
    ticket: Zeroizing<String>,
    proof: String,
    body: Vec<u8>,
    on_event: &Channel<RelayStreamEvent>,
) -> Result<(), String> {
    let mut authorization_bytes = Zeroizing::new(Vec::with_capacity(7 + ticket.len()));
    authorization_bytes.extend_from_slice(b"Bearer ");
    authorization_bytes.extend_from_slice(ticket.as_bytes());
    let mut authorization = HeaderValue::from_bytes(&authorization_bytes)
        .map_err(|_| "Relay Connection Ticket 无法写入请求".to_owned())?;
    authorization.set_sensitive(true);
    let response = client
        .post(endpoint)
        .header(AUTHORIZATION, authorization)
        .header("dpop", proof)
        .header(CONTENT_TYPE, "application/octet-stream")
        .header(ACCEPT, "application/x-ndjson")
        .body(body)
        .send()
        .await
        .map_err(|_| "Relay 网络请求失败".to_owned())?;
    drop(ticket);
    if response.status().as_u16() == 503 {
        on_event
            .send(RelayStreamEvent::Head {
                status: 503,
                content_type: String::new(),
            })
            .map_err(|_| "Relay 前端通道已关闭".to_owned())?;
        return on_event
            .send(RelayStreamEvent::End)
            .map_err(|_| "Relay 前端通道已关闭".to_owned());
    }
    if response.status().as_u16() != 200 {
        return Err(format!("Relay 请求失败（{}）", response.status().as_u16()));
    }
    let content_type = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();
    if content_type != "application/x-ndjson" {
        return Err("Relay 返回了非预期响应类型".to_owned());
    }
    on_event
        .send(RelayStreamEvent::Head {
            status: 200,
            content_type: content_type.to_owned(),
        })
        .map_err(|_| "Relay 前端通道已关闭".to_owned())?;
    let mut total = 0_usize;
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| "Relay 响应流中断".to_owned())?;
        total = total
            .checked_add(chunk.len())
            .filter(|total| *total <= MAX_RELAY_STREAM_BYTES)
            .ok_or_else(|| "Relay 响应流超过大小限制".to_owned())?;
        for part in chunk.chunks(MAX_IPC_CHUNK_BYTES) {
            on_event
                .send(RelayStreamEvent::Chunk {
                    data: general_purpose::STANDARD.encode(part),
                })
                .map_err(|_| "Relay 前端通道已关闭".to_owned())?;
        }
    }
    on_event
        .send(RelayStreamEvent::End)
        .map_err(|_| "Relay 前端通道已关闭".to_owned())
}

fn validate_relay_endpoint(value: &str) -> Result<Url, String> {
    if value.trim() != value || value.len() > 2_048 {
        return Err("Relay endpoint 无效".to_owned());
    }
    let url = Url::parse(value).map_err(|_| "Relay endpoint 无效".to_owned())?;
    let host = url
        .host_str()
        .ok_or_else(|| "Relay endpoint 缺少主机".to_owned())?;
    if url.scheme() != "https"
        && !(url.scheme() == "http" && matches!(host, "127.0.0.1" | "localhost" | "::1"))
    {
        return Err("Relay endpoint 必须使用 HTTPS；本机开发可以使用 HTTP loopback".to_owned());
    }
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.as_str() != value
    {
        return Err("Relay endpoint 不是规范安全地址".to_owned());
    }
    let segments = url
        .path_segments()
        .ok_or_else(|| "Relay endpoint 路径无效".to_owned())?
        .collect::<Vec<_>>();
    if segments.len() != 7
        || segments[0] != "v1"
        || segments[1] != "routes"
        || segments[3] != "nodes"
        || segments[5] != "runtimes"
    {
        return Err("Relay endpoint 路径无效".to_owned());
    }
    validate_identifier(segments[2], 128, "Relay route ID")?;
    validate_identifier(segments[4], 128, "Relay node ID")?;
    validate_identifier(segments[6], 128, "Relay runtime ID")?;
    Ok(url)
}

fn validate_ticket(value: &str) -> Result<(), String> {
    if value.is_empty()
        || value.len() > MAX_CONNECTION_TICKET_BYTES
        || value.trim() != value
        || value.chars().any(char::is_whitespace)
    {
        return Err("Relay Connection Ticket 无效".to_owned());
    }
    Ok(())
}

fn validate_identifier(value: &str, maximum: usize, label: &str) -> Result<(), String> {
    if value.is_empty()
        || value.len() > maximum
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return Err(format!("{label} 无效"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{validate_relay_endpoint, DesktopRelayState};

    #[test]
    fn relay_endpoint_is_exact_and_cannot_target_arbitrary_paths() {
        assert!(validate_relay_endpoint(
            "https://relay.example.com/v1/routes/route-a/nodes/node-a/runtimes/runtime-a"
        )
        .is_ok());
        assert!(validate_relay_endpoint("https://relay.example.com/admin").is_err());
        assert!(validate_relay_endpoint(
            "http://169.254.169.254/v1/routes/route-a/nodes/node-a/runtimes/runtime-a"
        )
        .is_err());
    }

    #[test]
    fn proof_thumbprint_is_stable_for_the_native_key() {
        let state = DesktopRelayState::new().unwrap();
        assert_eq!(state.proof_key_thumbprint(), state.proof_key_thumbprint());
        assert!(!state.proof_key_thumbprint().contains('='));
    }
}
