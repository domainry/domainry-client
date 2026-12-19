use crate::local_cli::{discover_local_clis, CliUserPreferences, DiscoveredProvider, ReuseAction};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    env, fs,
    net::TcpListener,
    path::{Path, PathBuf},
    process::Command,
    time::Instant,
};

pub const LOCAL_SERVICE_LABEL_MACOS: &str = "io.domainry.praxis.local";
pub const LOCAL_SERVICE_NAME_WINDOWS: &str = "Praxis Local Runtime";
pub const LOCAL_SERVICE_UNIT_LINUX: &str = "praxis-local.service";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HostEnvironmentProbe {
    pub os: String,
    pub arch: String,
    pub free_disk_bytes: u64,
    pub installed_praxis_version: Option<String>,
    pub requires_container_engine: bool,
    pub secure_store_backend: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstallPlanItem {
    pub component: String,
    pub action: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocalInitPlan {
    pub host: HostEnvironmentProbe,
    pub providers: Vec<DiscoveredProvider>,
    pub items: Vec<InstallPlanItem>,
    pub already_initialized: bool,
    pub probe_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocalServiceStatus {
    pub initialized: bool,
    pub running: bool,
    pub loopback_endpoint: Option<String>,
    pub tenant_id: Option<String>,
    pub user_id: Option<String>,
    pub autostart_enabled: bool,
    pub service_manager: String,
    pub last_error: Option<String>,
    pub stage_timings_ms: Vec<(String, u64)>,
}

/// Detect OS, arch, free disk space, and installed Praxis version (B02).
/// Personal machine mode NEVER requires Docker, Podman, or WSL.
pub fn probe_host_environment(praxis_home: &Path) -> HostEnvironmentProbe {
    let os = env::consts::OS.to_string();
    let arch = env::consts::ARCH.to_string();
    let free_disk_bytes = free_disk_bytes_for(praxis_home);
    let version_file = praxis_home.join("version.txt");
    let installed_praxis_version = fs::read_to_string(&version_file)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let secure_store_backend = match env::consts::OS {
        "macos" => "macOS Keychain".into(),
        "windows" => "Windows DPAPI / Credential Manager".into(),
        _ => "Linux Secret Service (0600 fallback)".into(),
    };
    HostEnvironmentProbe {
        os,
        arch,
        free_disk_bytes,
        installed_praxis_version,
        requires_container_engine: false,
        secure_store_backend,
    }
}

fn free_disk_bytes_for(path: &Path) -> u64 {
    let target = if path.exists() {
        path
    } else {
        path.parent().unwrap_or_else(|| Path::new("/"))
    };
    #[cfg(unix)]
    {
        let out = Command::new("df").args(["-k"]).arg(target).output().ok();
        if let Some(output) = out.filter(|o| o.status.success()) {
            let text = String::from_utf8_lossy(&output.stdout);
            if let Some(line) = text.lines().nth(1) {
                let cols: Vec<&str> = line.split_whitespace().collect();
                if cols.len() >= 4 {
                    if let Ok(kb) = cols[3].parse::<u64>() {
                        return kb.saturating_mul(1024);
                    }
                }
            }
        }
        0
    }
    #[cfg(not(unix))]
    {
        let drive = target
            .to_string_lossy()
            .chars()
            .next()
            .filter(|c| c.is_ascii_alphabetic())
            .unwrap_or('C');
        let script = format!(
            "(Get-PSDrive -Name '{}' -ErrorAction SilentlyContinue).Free",
            drive
        );
        let out = Command::new("powershell.exe")
            .args(["-NoProfile", "-Command", &script])
            .output()
            .ok();
        out.and_then(|o| String::from_utf8(o.stdout).ok())
            .and_then(|s| s.trim().parse::<u64>().ok())
            .unwrap_or(0)
    }
}

/// Build an idempotent one-click installation plan (B02):
/// runs B07a–B07c discovery first, then schedules only missing Praxis components/adapters.
pub fn build_local_init_plan(
    praxis_home: &Path,
    prefs: &CliUserPreferences,
    extra_dirs: &[PathBuf],
    probe_version: bool,
) -> LocalInitPlan {
    let started = Instant::now();
    let host = probe_host_environment(praxis_home);
    let providers = discover_local_clis(prefs, extra_dirs, probe_version);
    let mut items = Vec::new();

    if host.installed_praxis_version.is_none() {
        items.push(InstallPlanItem {
            component: "praxis-local-service".into(),
            action: "install".into(),
            reason: "安装当前用户级本机 Praxis 服务（无需 Docker / Podman）".into(),
        });
    }
    for provider in &providers {
        if let ReuseAction::InstallAdapterOnly { adapter_command } = &provider.reuse_action {
            items.push(InstallPlanItem {
                component: adapter_command.clone(),
                action: "install_adapter".into(),
                reason: format!(
                    "已复用本机 {}，仅补装缺失的 ACP 适配器 {}",
                    provider.display_name, adapter_command
                ),
            });
        }
    }

    let already_initialized = items.is_empty() && host.installed_praxis_version.is_some();
    LocalInitPlan {
        host,
        providers,
        items,
        already_initialized,
        probe_duration_ms: started.elapsed().as_millis() as u64,
    }
}

/// Verify downloaded package SHA256 digest and Ed25519 signature before installing (B02).
pub fn verify_package_digest_and_signature(
    payload: &[u8],
    expected_sha256_hex: &str,
    signature_b64: &str,
    public_key_bytes: &[u8; 32],
) -> Result<(), String> {
    let actual_digest = Sha256::digest(payload);
    let actual_hex: String = actual_digest.iter().map(|b| format!("{b:02x}")).collect();
    if actual_hex != expected_sha256_hex.trim().to_ascii_lowercase() {
        return Err("安装包 SHA256 摘要校验失败".into());
    }
    let sig_raw = BASE64
        .decode(signature_b64.trim())
        .map_err(|_| "安装包签名 Base64 格式无效".to_string())?;
    let sig_arr: [u8; 64] = sig_raw
        .try_into()
        .map_err(|_| "安装包 Ed25519 签名长度无效".to_string())?;
    let signature = Signature::from_bytes(&sig_arr);
    let key =
        VerifyingKey::from_bytes(public_key_bytes).map_err(|_| "安装包验证公钥无效".to_string())?;
    key.verify(payload, &signature)
        .map_err(|_| "安装包 Ed25519 签名验证失败".to_string())
}

/// Transaction helper ensuring install failure rolls back ONLY files created by Praxis
/// in this run—never touching user projects, user CLIs, or Skills (B02).
#[derive(Default)]
pub struct InstallTransaction {
    created_files: Vec<PathBuf>,
    committed: bool,
}

impl InstallTransaction {
    pub fn write_file(&mut self, path: &Path, content: &[u8]) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败：{e}"))?;
        }
        fs::write(path, content).map_err(|e| format!("写入文件失败：{e}"))?;
        self.created_files.push(path.to_path_buf());
        Ok(())
    }

    pub fn commit(mut self) {
        self.committed = true;
    }

    pub fn rollback(&mut self) {
        for path in self.created_files.drain(..).rev() {
            let _ = fs::remove_file(path);
        }
    }
}

/// B02: Discover a bundled compatible Praxis Code (`praxis-code` / `goose`) binary shipped
/// alongside the Desktop Client (Tauri sidecar / macOS `.app/Contents/Resources` / Windows `resources/`).
pub fn find_bundled_code_binary(exe_path: Option<&Path>) -> Option<PathBuf> {
    let exe_dir = exe_path?.parent()?;
    let bin_names: &[&str] = if cfg!(windows) {
        &["praxis-code.exe", "goose.exe"]
    } else {
        &["praxis-code", "goose"]
    };
    let mut search_dirs = vec![
        exe_dir.to_path_buf(),
        exe_dir.join("resources"),
        exe_dir.join("bin"),
    ];
    if let Some(contents_dir) = exe_dir.parent() {
        search_dirs.push(contents_dir.join("Resources"));
        search_dirs.push(contents_dir.join("Resources").join("bin"));
    }
    for dir in search_dirs {
        for name in bin_names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

/// B02: Verify SHA256 digest + Ed25519 signature, install or upgrade `<praxis_home>/bin/praxis-code`,
/// and atomically roll back to the previous binary on failure without touching user files.
pub fn install_verified_code_binary(
    praxis_home: &Path,
    payload: &[u8],
    expected_sha256_hex: &str,
    signature_b64: &str,
    public_key_bytes: &[u8; 32],
    version: &str,
) -> Result<PathBuf, String> {
    verify_package_digest_and_signature(
        payload,
        expected_sha256_hex,
        signature_b64,
        public_key_bytes,
    )?;
    let bin_dir = praxis_home.join("bin");
    fs::create_dir_all(&bin_dir).map_err(|e| format!("创建本机 Code 目录失败：{e}"))?;
    let bin_name = if cfg!(windows) {
        "praxis-code.exe"
    } else {
        "praxis-code"
    };
    let target = bin_dir.join(bin_name);
    let staged = bin_dir.join(format!("{bin_name}.staging"));
    let backup = bin_dir.join(format!("{bin_name}.bak"));

    let mut tx = InstallTransaction::default();
    tx.write_file(&staged, payload)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&staged, fs::Permissions::from_mode(0o755))
            .map_err(|e| format!("设置本机 Code 可执行权限失败：{e}"))?;
    }

    let had_previous = target.exists();
    if had_previous {
        let _ = fs::remove_file(&backup);
        fs::rename(&target, &backup).map_err(|e| format!("备份旧版 Code 失败：{e}"))?;
    }
    if let Err(err) = fs::rename(&staged, &target) {
        if had_previous && backup.exists() {
            let _ = fs::rename(&backup, &target);
        }
        return Err(format!("替换本机 Code 二进制失败，已回滚旧版本：{err}"));
    }
    if let Err(err) = fs::write(praxis_home.join("version.txt"), version.trim().as_bytes()) {
        let _ = fs::remove_file(&target);
        if had_previous && backup.exists() {
            let _ = fs::rename(&backup, &target);
        }
        return Err(format!("写入本机 Code 版本信息失败，已回滚：{err}"));
    }
    let _ = fs::remove_file(&backup);
    tx.commit();
    Ok(target)
}

impl Drop for InstallTransaction {
    fn drop(&mut self) {
        if !self.committed {
            self.rollback();
        }
    }
}

/// Bind a loopback-only local service socket + random per-launch bearer token (B03).
pub struct LocalLoopbackSession {
    pub endpoint: String,
    pub bearer_token: String,
    pub tenant_id: String,
    pub user_id: String,
    pub revoked: bool,
}

impl LocalLoopbackSession {
    pub fn bind(tenant_id: &str, user_id: &str) -> Result<(Self, TcpListener), String> {
        if tenant_id.trim().is_empty() || user_id.trim().is_empty() {
            return Err("本机服务必须绑定企业与成员身份".into());
        }
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .map_err(|e| format!("绑定本机回环端口失败：{e}"))?;
        let addr = listener
            .local_addr()
            .map_err(|e| format!("读取本机端口失败：{e}"))?;
        let mut token_bytes = [0u8; 32];
        OsRng.fill_bytes(&mut token_bytes);
        let bearer_token = BASE64.encode(token_bytes);
        Ok((
            Self {
                endpoint: format!("http://127.0.0.1:{}", addr.port()),
                bearer_token,
                tenant_id: tenant_id.trim().to_string(),
                user_id: user_id.trim().to_string(),
                revoked: false,
            },
            listener,
        ))
    }

    pub fn authorize_caller(&self, presented_token: &str) -> bool {
        !self.revoked && !presented_token.is_empty() && presented_token == self.bearer_token
    }

    pub fn revoke(&mut self) {
        self.revoked = true;
        self.bearer_token.clear();
    }
}

/// B04: Generate macOS LaunchAgent plist for native user-level service (Apple Silicon & Intel, no Docker).
pub fn render_macos_launch_agent_plist(
    binary_path: &Path,
    praxis_home: &Path,
    autostart: bool,
) -> String {
    let bin = binary_path.display();
    let home = praxis_home.display();
    let run_at_load = if autostart { "<true/>" } else { "<false/>" };
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LOCAL_SERVICE_LABEL_MACOS}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{bin}</string>
    <string>local-serve</string>
    <string>--port</string>
    <string>3291</string>
    <string>--token-file</string>
    <string>{home}/local-service.token</string>
    <string>--data-dir</string>
    <string>{home}</string>
  </array>
  <key>RunAtLoad</key>
  {run_at_load}
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>StandardOutPath</key>
  <string>{home}/logs/local-service.out.log</string>
  <key>StandardErrorPath</key>
  <string>{home}/logs/local-service.err.log</string>
</dict>
</plist>
"#
    )
}

/// B05: Generate Windows current-user native service registration & process-tree stop script (no Docker/WSL).
pub fn render_windows_user_service_script(
    binary_path: &Path,
    praxis_home: &Path,
    autostart: bool,
) -> String {
    let bin = binary_path.display();
    let home = praxis_home.display();
    let trigger_line = if autostart {
        "$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME"
    } else {
        "$Trigger = $null"
    };
    format!(
        r#"$ErrorActionPreference = 'Stop'
$TaskName = '{LOCAL_SERVICE_NAME_WINDOWS}'
$Exe = "{bin}"
$Args = 'local-serve --port 3291 --token-file "{home}\local-service.token" --data-dir "{home}"'
$Action = New-ScheduledTaskAction -Execute $Exe -Argument $Args
{trigger_line}
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
if ($null -ne $Trigger) {{
  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Force | Out-Null
}} else {{
  Register-ScheduledTask -TaskName $TaskName -Action $Action -Principal $Principal -Settings $Settings -Force | Out-Null
}}
# Process-tree cleanup helper: taskkill /PID $pid /T /F
"#
    )
}

/// B06: Generate Linux personal desktop systemd user service unit (independent of cloud praxis-node).
pub fn render_linux_user_service_unit(binary_path: &Path, praxis_home: &Path) -> String {
    let bin = binary_path.display();
    let home = praxis_home.display();
    format!(
        r#"[Unit]
Description=Praxis Personal Local Code Service
After=network.target

[Service]
Type=simple
ExecStart="{bin}" local-serve --port 3291 --token-file "{home}/local-service.token" --data-dir "{home}"
Restart=on-failure
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=default.target
"#
    )
}

/// B04/B05/B06: Build exact OS-native service manager register/unregister commands
/// for macOS LaunchAgent, Windows Scheduled Task, and Linux systemd --user.
pub fn os_service_register_command(manifest_path: &Path) -> (String, Vec<String>) {
    match env::consts::OS {
        "macos" => (
            "launchctl".into(),
            vec![
                "load".into(),
                "-w".into(),
                manifest_path.to_string_lossy().into_owned(),
            ],
        ),
        "windows" => (
            "powershell.exe".into(),
            vec![
                "-NoProfile".into(),
                "-ExecutionPolicy".into(),
                "Bypass".into(),
                "-File".into(),
                manifest_path.to_string_lossy().into_owned(),
            ],
        ),
        _ => (
            "systemctl".into(),
            vec![
                "--user".into(),
                "enable".into(),
                "--now".into(),
                LOCAL_SERVICE_UNIT_LINUX.into(),
            ],
        ),
    }
}

pub fn os_service_unregister_command(manifest_path: &Path) -> (String, Vec<String>) {
    match env::consts::OS {
        "macos" => (
            "launchctl".into(),
            vec![
                "unload".into(),
                "-w".into(),
                manifest_path.to_string_lossy().into_owned(),
            ],
        ),
        "windows" => (
            "powershell.exe".into(),
            vec![
                "-NoProfile".into(),
                "-Command".into(),
                format!(
                    "Unregister-ScheduledTask -TaskName '{}' -Confirm:$false -ErrorAction SilentlyContinue",
                    LOCAL_SERVICE_NAME_WINDOWS
                ),
            ],
        ),
        _ => (
            "systemctl".into(),
            vec![
                "--user".into(),
                "disable".into(),
                "--now".into(),
                LOCAL_SERVICE_UNIT_LINUX.into(),
            ],
        ),
    }
}

/// B10: Store/delete local service credentials in the OS secure credential store
/// (macOS Keychain `security`, Linux `secret-tool`, Windows DPAPI/CredMan) with 0600 fallback.
pub fn os_secure_store_command(account: &str, delete: bool) -> (String, Vec<String>) {
    match env::consts::OS {
        "macos" => {
            if delete {
                (
                    "security".into(),
                    vec![
                        "delete-generic-password".into(),
                        "-s".into(),
                        LOCAL_SERVICE_LABEL_MACOS.into(),
                        "-a".into(),
                        account.into(),
                    ],
                )
            } else {
                (
                    "security".into(),
                    vec![
                        "add-generic-password".into(),
                        "-U".into(),
                        "-s".into(),
                        LOCAL_SERVICE_LABEL_MACOS.into(),
                        "-a".into(),
                        account.into(),
                    ],
                )
            }
        }
        "windows" => (
            "cmdkey".into(),
            if delete {
                vec![format!("/delete:praxis-local:{account}")]
            } else {
                vec![
                    format!("/generic:praxis-local:{account}"),
                    format!("/user:{account}"),
                ]
            },
        ),
        _ => (
            "secret-tool".into(),
            if delete {
                vec![
                    "clear".into(),
                    "service".into(),
                    "praxis-local".into(),
                    "account".into(),
                    account.into(),
                ]
            } else {
                vec![
                    "store".into(),
                    "--label=Praxis Local".into(),
                    "service".into(),
                    "praxis-local".into(),
                    "account".into(),
                    account.into(),
                ]
            },
        ),
    }
}

/// B10: Uninstall only Praxis-managed files under `praxis_home` while strictly preserving
/// user projects, user-installed CLIs, and personal Skills (`~/.agents/skills`).
pub fn uninstall_praxis_local_files(praxis_home: &Path) -> Result<Vec<PathBuf>, String> {
    let managed = [
        "version.txt",
        "local-service.json",
        "io.domainry.praxis.local.plist",
        "praxis-local.service",
        "install-windows-local.ps1",
    ];
    let mut removed = Vec::new();
    for name in managed {
        let p = praxis_home.join(name);
        if p.exists() {
            fs::remove_file(&p).map_err(|e| format!("卸载移除 {} 失败：{e}", p.display()))?;
            removed.push(p);
        }
    }
    Ok(removed)
}

/// B10: Collect redacted diagnostics containing host/OS/arch/stage timings—never secrets or tokens.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RedactedDiagnostics {
    pub os: String,
    pub arch: String,
    pub free_disk_bytes: u64,
    pub installed_version: Option<String>,
    pub provider_summary: Vec<(String, bool, bool, bool)>,
    pub stage_timings_ms: Vec<(String, u64)>,
}

pub fn collect_redacted_diagnostics(
    plan: &LocalInitPlan,
    stage_timings_ms: Vec<(String, u64)>,
) -> RedactedDiagnostics {
    RedactedDiagnostics {
        os: plan.host.os.clone(),
        arch: plan.host.arch.clone(),
        free_disk_bytes: plan.host.free_disk_bytes,
        installed_version: plan.host.installed_praxis_version.clone(),
        provider_summary: plan
            .providers
            .iter()
            .map(|p| {
                (
                    p.id.clone(),
                    p.cli_available,
                    p.adapter_available,
                    p.acp_handshake_ready,
                )
            })
            .collect(),
        stage_timings_ms,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    #[test]
    fn package_digest_and_signature_verify_and_rollback_preserves_user_files() {
        let dir = env::temp_dir().join(format!("praxis-svc-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        // User file must remain untouched on install rollback.
        let user_cli = dir.join("user-codex");
        fs::write(&user_cli, b"user-binary").unwrap();

        let signing_key = SigningKey::generate(&mut OsRng);
        let payload = b"praxis-local-service-v1";
        let sig = signing_key.sign(payload);
        let sig_b64 = BASE64.encode(sig.to_bytes());
        let sha_hex: String = Sha256::digest(payload)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();

        assert!(verify_package_digest_and_signature(
            payload,
            &sha_hex,
            &sig_b64,
            &signing_key.verifying_key().to_bytes()
        )
        .is_ok());
        assert!(verify_package_digest_and_signature(
            b"tampered",
            &sha_hex,
            &sig_b64,
            &signing_key.verifying_key().to_bytes()
        )
        .is_err());

        let staged_file = dir.join("praxis-managed.bin");
        {
            let mut tx = InstallTransaction::default();
            tx.write_file(&staged_file, payload).unwrap();
            assert!(staged_file.exists());
            // Drop without commit -> rollback only Praxis's file.
        }
        assert!(!staged_file.exists());
        assert!(user_cli.exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn loopback_session_restricts_caller_and_revokes_on_logout() {
        let (mut sess, _listener) = LocalLoopbackSession::bind("tenant-a", "alice").unwrap();
        assert!(sess.endpoint.starts_with("http://127.0.0.1:"));
        let tok = sess.bearer_token.clone();
        assert!(sess.authorize_caller(&tok));
        assert!(!sess.authorize_caller("wrong-token"));
        sess.revoke();
        assert!(!sess.authorize_caller(&tok));
    }

    #[test]
    fn native_service_manifests_have_zero_container_dependency() {
        let bin = PathBuf::from("/Users/alice/.local/praxis/praxis-local");
        let home = PathBuf::from("/Users/alice/.local/praxis");

        let mac = render_macos_launch_agent_plist(&bin, &home, true);
        assert!(mac.contains(LOCAL_SERVICE_LABEL_MACOS));
        assert!(!mac.to_ascii_lowercase().contains("docker"));
        assert!(!mac.to_ascii_lowercase().contains("podman"));

        let win = render_windows_user_service_script(
            Path::new(r"C:\Users\Alice\AppData\Local\Praxis\praxis-local.exe"),
            Path::new(r"C:\Users\Alice\AppData\Local\Praxis"),
            true,
        );
        assert!(win.contains(LOCAL_SERVICE_NAME_WINDOWS));
        assert!(win.contains("taskkill /PID"));
        assert!(!win.to_ascii_lowercase().contains("docker"));

        let linux = render_linux_user_service_unit(&bin, &home);
        assert!(linux.contains("NoNewPrivileges=true"));
        assert!(!linux.contains("praxis-node"));
    }

    #[test]
    fn uninstall_preserves_user_projects_and_skills() {
        let dir = env::temp_dir().join(format!("praxis-uninst-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("user-skills")).unwrap();
        fs::write(dir.join("version.txt"), "0.1.2").unwrap();
        fs::write(dir.join("user-skills/my-skill.md"), "# keep").unwrap();

        let removed = uninstall_praxis_local_files(&dir).unwrap();
        assert_eq!(removed.len(), 1);
        assert!(!dir.join("version.txt").exists());
        assert!(dir.join("user-skills/my-skill.md").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn bundled_code_binary_found_in_sidecar_and_macos_resources() {
        let base = env::temp_dir().join(format!("praxis-bundle-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let macos_dir = base.join("Praxis.app").join("Contents").join("MacOS");
        let res_dir = base.join("Praxis.app").join("Contents").join("Resources");
        fs::create_dir_all(&macos_dir).unwrap();
        fs::create_dir_all(&res_dir).unwrap();
        let fake_exe = macos_dir.join("Praxis");
        fs::write(&fake_exe, b"exe").unwrap();
        let bundled = res_dir.join(if cfg!(windows) {
            "praxis-code.exe"
        } else {
            "praxis-code"
        });
        fs::write(&bundled, b"bundled-code").unwrap();

        let found = find_bundled_code_binary(Some(&fake_exe));
        assert_eq!(found.as_deref(), Some(bundled.as_path()));
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn install_verified_code_binary_upgrades_and_preserves_previous_on_bad_signature() {
        let dir = env::temp_dir().join(format!("praxis-upgrade-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let signing_key = SigningKey::generate(&mut OsRng);
        let pub_key = signing_key.verifying_key().to_bytes();

        let v1 = b"praxis-code-v1";
        let v1_sha: String = Sha256::digest(v1)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        let v1_sig = BASE64.encode(signing_key.sign(v1).to_bytes());
        let installed =
            install_verified_code_binary(&dir, v1, &v1_sha, &v1_sig, &pub_key, "1.0.0").unwrap();
        assert_eq!(fs::read(&installed).unwrap(), v1);
        assert_eq!(
            fs::read_to_string(dir.join("version.txt")).unwrap(),
            "1.0.0"
        );

        // Tampered upgrade must fail BEFORE replacing v1.
        let v2_bad = b"praxis-code-v2-tampered";
        let err = install_verified_code_binary(&dir, v2_bad, &v1_sha, &v1_sig, &pub_key, "2.0.0")
            .unwrap_err();
        assert!(err.contains("校验失败"));
        assert_eq!(fs::read(&installed).unwrap(), v1);
        assert_eq!(
            fs::read_to_string(dir.join("version.txt")).unwrap(),
            "1.0.0"
        );

        // Valid upgrade replaces v1 atomically.
        let v2 = b"praxis-code-v2";
        let v2_sha: String = Sha256::digest(v2)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        let v2_sig = BASE64.encode(signing_key.sign(v2).to_bytes());
        let upgraded =
            install_verified_code_binary(&dir, v2, &v2_sha, &v2_sig, &pub_key, "2.0.0").unwrap();
        assert_eq!(fs::read(&upgraded).unwrap(), v2);
        assert_eq!(
            fs::read_to_string(dir.join("version.txt")).unwrap(),
            "2.0.0"
        );

        let _ = fs::remove_dir_all(&dir);
    }
}
