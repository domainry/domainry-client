//! User-operated local shells. These are never exposed as agent tools.
use super::{ControlHttp, DesktopLocalDevState};
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::{Arc, Mutex},
};
use tauri::{ipc::Channel, State};

#[derive(Default, Clone)]
pub struct Terminals(Arc<Mutex<HashMap<String, Terminal>>>);
struct Terminal {
    master: Box<dyn MasterPty + Send>,
    input: std::sync::mpsc::SyncSender<String>,
    child: Shell,
}

// Drop the master and input sender before reaping the shell. On macOS a
// shell can wait for pending terminal output to drain while exiting.
struct Shell(Option<Box<dyn Child + Send + Sync>>);
impl Drop for Shell {
    fn drop(&mut self) {
        if let Some(mut child) = self.0.take() {
            if matches!(child.try_wait(), Ok(None)) {
                std::thread::spawn(move || {
                    let _ = child.kill();
                    let _ = child.wait();
                });
            }
        }
    }
}
fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.clamp(2, 1000),
        rows: rows.clamp(1, 500),
        pixel_width: 0,
        pixel_height: 0,
    }
}
fn start(cwd: &str, cols: u16, rows: u16) -> Result<(Terminal, Box<dyn Read + Send>), String> {
    let pair = native_pty_system()
        .openpty(size(cols, rows))
        .map_err(|e| e.to_string())?;
    let mut command = CommandBuilder::new_default_prog();
    command.cwd(cwd);
    command.env_clear();
    for (key, value) in std::env::vars_os() {
        if let Some(name) = key.to_str() {
            if matches!(
                name,
                "HOME"
                    | "USER"
                    | "LOGNAME"
                    | "PATH"
                    | "SHELL"
                    | "LANG"
                    | "TMPDIR"
                    | "USERPROFILE"
                    | "APPDATA"
                    | "LOCALAPPDATA"
                    | "SystemRoot"
                    | "COMSPEC"
                    | "PATHEXT"
                    | "WINDIR"
                    | "TEMP"
                    | "TMP"
            ) || name.starts_with("LC_")
            {
                command.env(key, value);
            }
        }
    }
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    let mut writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| e.to_string())?;
    // A foreground program can stop reading its PTY. Never hold the registry
    // lock while writing or it would block resizing/closing every other tab.
    let (input, pending) = std::sync::mpsc::sync_channel::<String>(128);
    std::thread::spawn(move || {
        for data in pending {
            if writer.write_all(data.as_bytes()).is_err() {
                break;
            }
        }
    });
    Ok((
        Terminal {
            master: pair.master,
            input,
            child: Shell(Some(child)),
        },
        reader,
    ))
}
#[tauri::command]
pub async fn terminal_open(
    state: State<'_, DesktopLocalDevState>,
    http: State<'_, ControlHttp>,
    shells: State<'_, Terminals>,
    id: String,
    cwd: String,
    cols: u16,
    rows: u16,
    output: Channel<Value>,
) -> Result<(), String> {
    super::projects::require_root(state, http, &cwd).await?;
    let registry = shells.inner().clone();
    let mut map = registry.0.lock().map_err(|_| "终端不可用")?;
    if map.contains_key(&id) || map.len() >= 16 {
        return Err("终端已存在或已达到上限".into());
    }
    let (shell, mut reader) = start(&cwd, cols, rows)?;
    map.insert(id.clone(), shell);
    drop(map);
    std::thread::spawn(move || {
        let mut bytes = [0; 16384];
        loop {
            match reader.read(&mut bytes) {
                Ok(0) => break,
                Ok(n) => {
                    if output.send(json!({"data":&bytes[..n]})).is_err() {
                        break;
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(_) => break,
            }
        }
        let finished = registry.0.lock().ok().and_then(|mut m| m.remove(&id));
        let exit = finished
            .and_then(|mut t| t.child.0.as_mut()?.try_wait().ok().flatten())
            .map(|s| s.exit_code())
            .unwrap_or(0);
        let _ = output.send(json!({"exit":exit}));
    });
    Ok(())
}
#[tauri::command]
pub async fn terminal_control(
    shells: State<'_, Terminals>,
    id: String,
    action: String,
    data: Option<String>,
    cols: Option<u16>,
    rows: Option<u16>,
) -> Result<(), String> {
    let mut map = shells.0.lock().map_err(|_| "终端不可用")?;
    if action == "close" {
        let shell = map.remove(&id);
        drop(map);
        drop(shell);
        return Ok(());
    }
    let shell = map.get_mut(&id).ok_or("终端已退出")?;
    match action.as_str() {
        "input" => shell
            .input
            .try_send(data.ok_or("缺少输入")?)
            .map_err(|e| e.to_string()),
        "resize" => shell
            .master
            .resize(size(cols.ok_or("缺少列数")?, rows.ok_or("缺少行数")?))
            .map_err(|e| e.to_string()),
        _ => Err("未知终端操作".into()),
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn interactive_shell_has_workspace_and_receives_resize() {
        let cwd = std::env::temp_dir().canonicalize().unwrap();
        let (terminal, mut reader) = start(cwd.to_str().unwrap(), 80, 20).unwrap();
        let (send, recv) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let mut bytes = [0; 4096];
            let mut text = String::new();
            while let Ok(n) = reader.read(&mut bytes) {
                if n == 0 {
                    break;
                }
                text.push_str(&String::from_utf8_lossy(&bytes[..n]));
                if text.contains("DECK_PTY_OK") {
                    break;
                }
            }
            let _ = send.send(text);
        });
        terminal.master.resize(size(91, 29)).unwrap();
        terminal
            .input
            .send("pwd -P; stty size; printf 'DECK_%s_OK\\n' PTY\r".into())
            .unwrap();
        let output = recv
            .recv_timeout(std::time::Duration::from_secs(12))
            .expect("interactive shell timed out");
        assert!(output.contains(cwd.to_str().unwrap()));
        assert!(output.contains("29 91"));
        assert!(output.contains("DECK_PTY_OK"));
    }
}
