use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    env, fs,
    path::{Path, PathBuf},
    process::Command,
};

/// Registered Agent CLI descriptor (B07a).
/// Discovery strictly checks only registered provider commands and adapters—never arbitrary PATH binaries.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CliProviderSpec {
    pub id: String,
    pub display_name: String,
    pub cli_commands: Vec<String>,
    pub adapter_commands: Vec<String>,
    pub native_acp_supported: bool,
    pub adapter_requires_cli: bool,
    pub min_compatible_major: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredBinary {
    pub command: String,
    pub raw_path: PathBuf,
    pub resolved_path: PathBuf,
    pub version: Option<String>,
    pub source: String,
    pub is_symlink: bool,
    pub is_windows_wrapper: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ReuseAction {
    ConnectDirect,
    ReuseCliAndAdapter,
    InstallAdapterOnly { adapter_command: String },
    NeedsCliInstall { cli_command: String },
    Incompatible { reason: String },
    NotInstalled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredProvider {
    pub id: String,
    pub display_name: String,
    pub cli_candidates: Vec<DiscoveredBinary>,
    pub adapter_candidates: Vec<DiscoveredBinary>,
    pub selected_cli_path: Option<PathBuf>,
    pub selected_adapter_path: Option<PathBuf>,
    pub cli_available: bool,
    pub adapter_available: bool,
    pub acp_handshake_ready: bool,
    pub reuse_action: ReuseAction,
    pub status_reason: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CliUserPreferences {
    /// Custom executable paths configured by the user per provider id (B07a).
    pub custom_paths: BTreeMap<String, PathBuf>,
    /// User-selected CLI path when multiple versions exist (B07b).
    pub selected_paths: BTreeMap<String, PathBuf>,
}

/// Built-in registered provider inventory (B07a).
pub fn registered_providers() -> Vec<CliProviderSpec> {
    vec![
        CliProviderSpec {
            id: "codex".into(),
            display_name: "Codex CLI".into(),
            cli_commands: vec!["codex".into()],
            adapter_commands: vec!["codex-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "claude".into(),
            display_name: "Claude Code (CC)".into(),
            cli_commands: vec!["claude".into()],
            adapter_commands: vec!["claude-agent-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "goose".into(),
            display_name: "Goose / Praxis CLI".into(),
            cli_commands: vec!["goose".into()],
            adapter_commands: vec![],
            native_acp_supported: true,
            adapter_requires_cli: false,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "copilot".into(),
            display_name: "GitHub Copilot CLI".into(),
            cli_commands: vec!["copilot".into(), "github-copilot-cli".into()],
            adapter_commands: vec!["copilot-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "cursor-agent".into(),
            display_name: "Cursor Agent".into(),
            cli_commands: vec!["cursor-agent".into()],
            adapter_commands: vec!["cursor-agent-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "pi".into(),
            display_name: "Pi Agent".into(),
            cli_commands: vec!["pi".into()],
            adapter_commands: vec!["pi-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
        CliProviderSpec {
            id: "amp".into(),
            display_name: "Amp CLI".into(),
            cli_commands: vec!["amp".into()],
            adapter_commands: vec!["amp-acp".into()],
            native_acp_supported: false,
            adapter_requires_cli: true,
            min_compatible_major: 0,
        },
    ]
}

/// Build an ordered list of search directories covering desktop vs login-shell PATH
/// differences, Homebrew, npm global, Cargo, nvm, volta, asdf, mise, and Windows shims (B07b).
pub fn build_search_directories(extra_dirs: &[PathBuf]) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let mut seen = BTreeSet::new();
    let mut push_unique = |p: PathBuf| {
        if !p.as_os_str().is_empty() && seen.insert(p.clone()) {
            dirs.push(p);
        }
    };

    for dir in extra_dirs {
        push_unique(dir.clone());
    }
    if let Some(path_var) = env::var_os("PATH") {
        for p in env::split_paths(&path_var) {
            push_unique(p);
        }
    }

    if let Some(home) = home_dir() {
        for rel in [
            ".local/bin",
            ".cargo/bin",
            ".npm-global/bin",
            ".volta/bin",
            ".asdf/shims",
            ".mise/shims",
            ".bun/bin",
            "bin",
        ] {
            push_unique(home.join(rel));
        }
        // Scan nvm installed node bin directories (newest first).
        let nvm_versions = home.join(".nvm/versions/node");
        if let Ok(entries) = fs::read_dir(&nvm_versions) {
            let mut versions: Vec<PathBuf> = entries
                .flatten()
                .map(|e| e.path().join("bin"))
                .filter(|p| p.is_dir())
                .collect();
            versions.sort();
            versions.reverse();
            for v in versions {
                push_unique(v);
            }
        }
    }

    #[cfg(unix)]
    {
        for sys in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
            push_unique(PathBuf::from(sys));
        }
    }
    #[cfg(windows)]
    {
        if let Some(appdata) = env::var_os("APPDATA") {
            push_unique(PathBuf::from(appdata).join("npm"));
        }
        if let Some(local_appdata) = env::var_os("LOCALAPPDATA") {
            push_unique(PathBuf::from(local_appdata).join("Programs"));
        }
    }
    dirs
}

fn home_dir() -> Option<PathBuf> {
    env::var_os("HOME")
        .or_else(|| env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

/// Classify the installation source of a binary path (B07b).
pub fn classify_binary_source(path: &Path, is_custom: bool) -> String {
    if is_custom {
        return "custom".into();
    }
    let text = path.to_string_lossy().to_ascii_lowercase();
    if text.contains("/opt/homebrew/") || text.contains("/cellar/") {
        "homebrew".into()
    } else if text.contains("/.nvm/") {
        "nvm".into()
    } else if text.contains("/.volta/") {
        "volta".into()
    } else if text.contains("/.asdf/") || text.contains("/.mise/") {
        "version-manager".into()
    } else if text.contains("/.cargo/") {
        "cargo".into()
    } else if text.contains("npm") || text.contains("node_modules") {
        "npm".into()
    } else if text.contains("/.local/bin") {
        "user-local".into()
    } else {
        "system".into()
    }
}

/// Check if a file is an executable or Windows command wrapper (`.exe`, `.cmd`, `.bat`, `.ps1`).
pub fn is_runnable_candidate(path: &Path) -> (bool, bool) {
    let Ok(meta) = fs::metadata(path) else {
        return (false, false);
    };
    if !meta.is_file() {
        return (false, false);
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let is_win_wrapper = matches!(ext.as_str(), "cmd" | "bat" | "ps1");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let exec = (meta.permissions().mode() & 0o111) != 0;
        (exec || is_win_wrapper, is_win_wrapper)
    }
    #[cfg(not(unix))]
    {
        let runnable = matches!(ext.as_str(), "exe" | "cmd" | "bat" | "ps1" | "com");
        (runnable, is_win_wrapper)
    }
}

/// Probe `--version` safely on a known, registered binary (never opens a browser or blocks on stdin).
pub fn probe_binary_version(path: &Path) -> Option<String> {
    let mut child = Command::new(path)
        .arg("--version")
        .env("BROWSER", "false")
        .env("NO_BROWSER", "1")
        .env("CI", "1")
        .env("TERM", "dumb")
        .env("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .ok()?;
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(2);
    let output = loop {
        match child.try_wait() {
            Ok(Some(_)) => break child.wait_with_output().ok()?,
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            Err(_) => return None,
        }
    };
    let raw = if !output.stdout.is_empty() {
        String::from_utf8_lossy(&output.stdout).to_string()
    } else {
        String::from_utf8_lossy(&output.stderr).to_string()
    };
    let line = raw.lines().find(|l| !l.trim().is_empty())?.trim();
    if line.is_empty() {
        None
    } else {
        Some(line.chars().take(120).collect())
    }
}

/// Parse leading semver major version from a version string (e.g. `codex 0.172.0` -> `Some(0)`).
pub fn parse_major_version(version: &str) -> Option<u32> {
    for token in version.split(|c: char| !(c.is_ascii_digit() || c == '.')) {
        if token.contains('.') {
            if let Some(first) = token.split('.').next() {
                if let Ok(major) = first.parse::<u32>() {
                    return Some(major);
                }
            }
        }
    }
    None
}

/// Find all installed candidates for a given command name across search directories (B07a/B07b).
pub fn find_command_candidates(
    command: &str,
    search_dirs: &[PathBuf],
    probe_version: bool,
) -> Vec<DiscoveredBinary> {
    let mut results = Vec::new();
    let mut seen_resolved = BTreeSet::new();
    let names: Vec<String> = if cfg!(windows) {
        vec![
            format!("{command}.exe"),
            format!("{command}.cmd"),
            format!("{command}.bat"),
            format!("{command}.ps1"),
            command.to_string(),
        ]
    } else {
        vec![command.to_string()]
    };

    for dir in search_dirs {
        for name in &names {
            let candidate = dir.join(name);
            let (runnable, is_win_wrapper) = is_runnable_candidate(&candidate);
            if !runnable {
                continue;
            }
            let is_symlink = fs::symlink_metadata(&candidate)
                .map(|m| m.file_type().is_symlink())
                .unwrap_or(false);
            let resolved = fs::canonicalize(&candidate).unwrap_or_else(|_| candidate.clone());
            if !seen_resolved.insert(resolved.clone()) {
                continue;
            }
            let version = if probe_version {
                probe_binary_version(&resolved)
            } else {
                None
            };
            let source = classify_binary_source(&candidate, false);
            results.push(DiscoveredBinary {
                command: command.to_string(),
                raw_path: candidate,
                resolved_path: resolved,
                version,
                source,
                is_symlink,
                is_windows_wrapper: is_win_wrapper,
            });
        }
    }
    results
}

/// Evaluate B07c reuse and compatibility policy for a single provider.
/// Never silently reinstalls, replaces, or upgrades user-installed CLIs.
pub fn evaluate_provider_reuse(
    spec: &CliProviderSpec,
    cli_candidates: Vec<DiscoveredBinary>,
    adapter_candidates: Vec<DiscoveredBinary>,
    prefs: &CliUserPreferences,
) -> DiscoveredProvider {
    let preferred_cli = prefs
        .selected_paths
        .get(&spec.id)
        .or_else(|| prefs.custom_paths.get(&spec.id));
    let selected_cli = preferred_cli
        .and_then(|p| {
            cli_candidates
                .iter()
                .find(|c| &c.raw_path == p || &c.resolved_path == p)
        })
        .or_else(|| cli_candidates.first())
        .cloned();
    let selected_adapter = adapter_candidates.first().cloned();

    let cli_available = selected_cli.is_some();
    let adapter_available = selected_adapter.is_some();

    // Check minimum major version compatibility when version is known.
    if let Some(cli) = &selected_cli {
        if spec.min_compatible_major > 0 {
            if let Some(ver) = &cli.version {
                if let Some(major) = parse_major_version(ver) {
                    if major < spec.min_compatible_major {
                        return DiscoveredProvider {
                            id: spec.id.clone(),
                            display_name: spec.display_name.clone(),
                            cli_candidates,
                            adapter_candidates,
                            selected_cli_path: Some(cli.resolved_path.clone()),
                            selected_adapter_path: selected_adapter.map(|a| a.resolved_path),
                            cli_available,
                            adapter_available,
                            acp_handshake_ready: false,
                            reuse_action: ReuseAction::Incompatible {
                                reason: format!(
                                    "已安装版本 {ver} 低于最低兼容主版本 {}，不会自动覆盖用户程序",
                                    spec.min_compatible_major
                                ),
                            },
                            status_reason: format!(
                                "版本不兼容（{ver}），请手动升级或选择其他版本"
                            ),
                        };
                    }
                }
            }
        }
    }

    let (acp_handshake_ready, reuse_action, status_reason) = if cli_available {
        if spec.native_acp_supported {
            (
                true,
                ReuseAction::ConnectDirect,
                "已识别本机 CLI，原生支持 ACP，可直接连接".into(),
            )
        } else if adapter_available {
            (
                true,
                ReuseAction::ReuseCliAndAdapter,
                "已识别本机 CLI 与 ACP 适配器，可直接复用".into(),
            )
        } else if let Some(adapter_cmd) = spec.adapter_commands.first() {
            (
                false,
                ReuseAction::InstallAdapterOnly {
                    adapter_command: adapter_cmd.clone(),
                },
                format!("已复用本机 CLI，仅需补装适配器 {adapter_cmd}"),
            )
        } else {
            (
                false,
                ReuseAction::Incompatible {
                    reason: "暂未提供该 CLI 的 ACP 桥接适配器".into(),
                },
                "暂不支持该 CLI 的 ACP 接入".into(),
            )
        }
    } else if adapter_available {
        if spec.adapter_requires_cli {
            let cli_cmd = spec
                .cli_commands
                .first()
                .cloned()
                .unwrap_or_else(|| spec.id.clone());
            (
                false,
                ReuseAction::NeedsCliInstall {
                    cli_command: cli_cmd.clone(),
                },
                format!("仅发现适配器，仍需安装 {cli_cmd} CLI"),
            )
        } else {
            (
                true,
                ReuseAction::ReuseCliAndAdapter,
                "适配器独立可用，可直接握手".into(),
            )
        }
    } else {
        (false, ReuseAction::NotInstalled, "本机未检测到该 CLI".into())
    };

    DiscoveredProvider {
        id: spec.id.clone(),
        display_name: spec.display_name.clone(),
        cli_candidates,
        adapter_candidates,
        selected_cli_path: selected_cli.map(|c| c.resolved_path),
        selected_adapter_path: selected_adapter.map(|a| a.resolved_path),
        cli_available,
        adapter_available,
        acp_handshake_ready,
        reuse_action,
        status_reason,
    }
}

/// Read static version metadata from a sibling `package.json` without executing any binary.
/// Auto-discovery must never spawn external CLIs so third-party wrappers cannot trigger browser logins.
fn read_static_package_version(resolved_path: &Path) -> Option<String> {
    let pkg = resolved_path
        .parent()
        .and_then(|d| d.parent())
        .map(|d| d.join("package.json"))?;
    let raw = fs::read_to_string(pkg).ok()?;
    let val: serde_json::Value = serde_json::from_str(&raw).ok()?;
    val.get("version")
        .and_then(|v| v.as_str())
        .map(ToOwned::to_owned)
}

/// Run discovery strictly within the provided `search_dirs` without executing any binary.
pub fn discover_local_clis_in_dirs(
    prefs: &CliUserPreferences,
    search_dirs: &[PathBuf],
) -> Vec<DiscoveredProvider> {
    registered_providers()
        .into_iter()
        .map(|spec| {
            let mut cli_candidates = Vec::new();
            // Custom user-configured path takes priority if valid and executable.
            if let Some(custom_path) = prefs.custom_paths.get(&spec.id) {
                let (runnable, is_win_wrapper) = is_runnable_candidate(custom_path);
                if runnable {
                    let is_symlink = fs::symlink_metadata(custom_path)
                        .map(|m| m.file_type().is_symlink())
                        .unwrap_or(false);
                    let resolved =
                        fs::canonicalize(custom_path).unwrap_or_else(|_| custom_path.clone());
                    let version = read_static_package_version(&resolved);
                    cli_candidates.push(DiscoveredBinary {
                        command: spec
                            .cli_commands
                            .first()
                            .cloned()
                            .unwrap_or_else(|| spec.id.clone()),
                        raw_path: custom_path.clone(),
                        resolved_path: resolved,
                        version,
                        source: classify_binary_source(custom_path, true),
                        is_symlink,
                        is_windows_wrapper: is_win_wrapper,
                    });
                }
            }
            for cmd in &spec.cli_commands {
                for found in find_command_candidates(cmd, search_dirs, false) {
                    if !cli_candidates
                        .iter()
                        .any(|c| c.resolved_path == found.resolved_path)
                    {
                        let mut item = found;
                        item.version = read_static_package_version(&item.resolved_path);
                        cli_candidates.push(item);
                    }
                }
            }
            let mut adapter_candidates: Vec<DiscoveredBinary> = Vec::new();
            for adapter in &spec.adapter_commands {
                for found in find_command_candidates(adapter, search_dirs, false) {
                    if !adapter_candidates
                        .iter()
                        .any(|c| c.resolved_path == found.resolved_path)
                    {
                        let mut item = found;
                        item.version = read_static_package_version(&item.resolved_path);
                        adapter_candidates.push(item);
                    }
                }
            }
            evaluate_provider_reuse(&spec, cli_candidates, adapter_candidates, prefs)
        })
        .collect()
}

/// Run full discovery across all registered providers (B07a–B07c).
/// Never executes discovered binaries during passive discovery to avoid third-party login side effects.
pub fn discover_local_clis(
    prefs: &CliUserPreferences,
    extra_dirs: &[PathBuf],
    _probe_version: bool,
) -> Vec<DiscoveredProvider> {
    let search_dirs = build_search_directories(extra_dirs);
    discover_local_clis_in_dirs(prefs, &search_dirs)
}

/// Re-verify a user's selected executable path right before launch (B07b).
pub fn verify_selected_cli_before_launch(path: &Path) -> Result<PathBuf, String> {
    let (runnable, _) = is_runnable_candidate(path);
    if !runnable {
        return Err(format!(
            "选定的 CLI 路径不可执行或已移除：{}",
            path.display()
        ));
    }
    fs::canonicalize(path).map_err(|e| format!("无法解析 CLI 实际路径：{e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(unix)]
    use std::os::unix::fs::PermissionsExt;

    fn write_fake_cli(dir: &Path, name: &str, version_out: &str) -> PathBuf {
        let path = dir.join(name);
        fs::write(&path, format!("#!/bin/sh\necho \"{version_out}\"\n")).unwrap();
        #[cfg(unix)]
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    #[test]
    fn discovers_codex_and_claude_reuses_cli_and_requests_only_missing_adapter() {
        let dir = env::temp_dir().join(format!("praxis-cli-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        // Side-effect trap: if discovery ever executes a binary, it creates `executed.flag`.
        let trap_flag = dir.join("executed.flag");
        let codex_bin = write_fake_cli(&dir, "codex", "codex 0.172.0");
        let claude_bin = dir.join("claude");
        fs::write(
            &claude_bin,
            format!("#!/bin/sh\ntouch \"{}\"\n", trap_flag.display()),
        )
        .unwrap();
        #[cfg(unix)]
        fs::set_permissions(&claude_bin, fs::Permissions::from_mode(0o755)).unwrap();
        let _claude_adapter = write_fake_cli(&dir, "claude-agent-acp", "claude-agent-acp 0.4.0");
        let _goose_bin = write_fake_cli(&dir, "goose", "goose 1.0.0");

        let mut prefs = CliUserPreferences::default();
        prefs.custom_paths.insert("codex".into(), codex_bin.clone());

        // Isolated search: only scans `dir`, never host PATH or /opt/homebrew/bin.
        let found = discover_local_clis_in_dirs(&prefs, &[dir.clone()]);
        assert!(
            !trap_flag.exists(),
            "passive CLI discovery must never execute external binaries"
        );

        let codex = found.iter().find(|p| p.id == "codex").unwrap();
        assert!(codex.cli_available);
        assert!(!codex.adapter_available);
        assert_eq!(
            codex.reuse_action,
            ReuseAction::InstallAdapterOnly {
                adapter_command: "codex-acp".into()
            }
        );

        let claude = found.iter().find(|p| p.id == "claude").unwrap();
        assert!(claude.cli_available);
        assert!(claude.adapter_available);
        assert!(claude.acp_handshake_ready);
        assert_eq!(claude.reuse_action, ReuseAction::ReuseCliAndAdapter);

        let goose = found.iter().find(|p| p.id == "goose").unwrap();
        assert!(goose.cli_available);
        assert!(goose.acp_handshake_ready);
        assert_eq!(goose.reuse_action, ReuseAction::ConnectDirect);

        assert!(verify_selected_cli_before_launch(&codex_bin).is_ok());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn incompatible_version_reports_reason_without_silent_upgrade() {
        let mut spec = registered_providers()
            .into_iter()
            .find(|p| p.id == "codex")
            .unwrap();
        spec.min_compatible_major = 2;
        let old = DiscoveredBinary {
            command: "codex".into(),
            raw_path: PathBuf::from("/usr/local/bin/codex"),
            resolved_path: PathBuf::from("/usr/local/bin/codex"),
            version: Some("codex 1.4.0".into()),
            source: "system".into(),
            is_symlink: false,
            is_windows_wrapper: false,
        };
        let res = evaluate_provider_reuse(&spec, vec![old], vec![], &CliUserPreferences::default());
        assert!(!res.acp_handshake_ready);
        assert!(matches!(res.reuse_action, ReuseAction::Incompatible { .. }));
    }

    #[test]
    fn adapter_only_requires_cli_when_spec_demands_it() {
        let spec = registered_providers()
            .into_iter()
            .find(|p| p.id == "claude")
            .unwrap();
        let adapter = DiscoveredBinary {
            command: "claude-agent-acp".into(),
            raw_path: PathBuf::from("/opt/homebrew/bin/claude-agent-acp"),
            resolved_path: PathBuf::from("/opt/homebrew/bin/claude-agent-acp"),
            version: Some("0.4.0".into()),
            source: "homebrew".into(),
            is_symlink: false,
            is_windows_wrapper: false,
        };
        let res =
            evaluate_provider_reuse(&spec, vec![], vec![adapter], &CliUserPreferences::default());
        assert!(!res.acp_handshake_ready);
        assert_eq!(
            res.reuse_action,
            ReuseAction::NeedsCliInstall {
                cli_command: "claude".into()
            }
        );
    }
}
