use super::{desktop_local_code_request, ControlHttp, DesktopLocalDevState};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
};
use tauri::State;

pub fn base(tenant: Option<&str>, user: Option<&str>) -> Result<PathBuf, String> {
    let scope = (
        tenant.filter(|s| !s.is_empty()).ok_or("企业未登录")?,
        user.filter(|s| !s.is_empty()).ok_or("用户未登录")?,
    );
    let key = Sha256::digest(serde_json::to_vec(&scope).map_err(|_| "账号信息不可用")?);
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or("用户目录不可用")?;
    Ok(home
        .join("Verdent")
        .join(format!("{key:x}")[..20].to_string()))
}

pub fn validate(base: &Path, name: &str) -> Result<(), &'static str> {
    if name.trim().is_empty() {
        return Err("NAME_REQUIRED");
    }
    if name.trim() != name
        || name.ends_with('.')
        || name.len() > 255
        || name
            .chars()
            .any(|c| c.is_control() || r#"/\:*?"<>|"#.contains(c))
    {
        return Err("INVALID_CHARACTERS");
    }
    match base.join(name).symlink_metadata() {
        Ok(_) => Err("NAME_EXISTS"),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(_) => Err("INVALID_CHARACTERS"),
    }
}

pub fn create(base: &Path, requested: &Path) -> Result<PathBuf, String> {
    let name = requested
        .file_name()
        .and_then(|v| v.to_str())
        .ok_or("项目名称无效")?;
    if requested.parent() != Some(base) {
        return Err("项目目录与当前账号不匹配".into());
    }
    for dir in [base.parent().ok_or("项目目录无效")?, base] {
        if let Err(e) = fs::create_dir(dir) {
            if e.kind() != ErrorKind::AlreadyExists
                || !dir.symlink_metadata().is_ok_and(|m| m.is_dir())
            {
                return Err("项目父目录不可用".into());
            }
        }
    }
    validate(base, name).map_err(|_| "项目名称无效或已存在")?;
    let path = base.join(name);
    fs::create_dir(&path).map_err(|_| "创建项目失败，请检查目录权限和项目名称")?;
    path.canonicalize().map_err(|_| "项目目录不可用".into())
}

pub async fn require_root(
    state: State<'_, DesktopLocalDevState>,
    http: State<'_, ControlHttp>,
    cwd: &str,
) -> Result<(), String> {
    let project = desktop_local_code_request(
        state.clone(),
        http.clone(),
        "POST".into(),
        "/v1/local/projects/default".into(),
        Some(json!({})),
    )
    .await?;
    if project["authorizedDir"].as_str() != Some(cwd) {
        let picked = desktop_local_code_request(
            state,
            http,
            "GET".into(),
            "/v1/local/projects/picked".into(),
            None,
        )
        .await?;
        if !picked["paths"]
            .as_array()
            .is_some_and(|paths| paths.iter().any(|path| path.as_str() == Some(cwd)))
        {
            return Err("项目目录未授权".into());
        }
    }
    Ok(())
}

fn reveal_target(root: &Path, path: &Path) -> Result<PathBuf, String> {
    if !root.is_absolute()
        || !path.starts_with(root)
        || root.canonicalize().as_deref().ok() != Some(root)
    {
        return Err("项目路径无效".into());
    }
    let target = path.canonicalize().map_err(|_| "找不到项目文件")?;
    if !target.starts_with(root) {
        return Err("文件不在当前工作区".into());
    }
    Ok(target)
}

#[tauri::command]
pub async fn desktop_reveal_project(
    state: State<'_, DesktopLocalDevState>,
    http: State<'_, ControlHttp>,
    root: String,
    path: String,
) -> Result<(), String> {
    require_root(state, http, &root).await?;
    tauri::async_runtime::spawn_blocking(move || {
        let target = reveal_target(Path::new(&root), Path::new(&path))?;
        // Never ask the OS to execute the selected file or its default handler.
        #[cfg(target_os = "macos")]
        let mut command = {
            let mut cmd = std::process::Command::new("/usr/bin/open");
            if target.is_dir() {
                cmd.args(["-a", "Finder"]);
            } else {
                cmd.arg("-R");
            }
            cmd.arg(target);
            cmd
        };
        #[cfg(windows)]
        let mut command = {
            let mut cmd = std::process::Command::new("explorer.exe");
            if !target.is_dir() {
                cmd.arg("/select,");
            }
            cmd.arg(target);
            cmd
        };
        #[cfg(not(any(windows, target_os = "macos")))]
        let mut command = {
            let mut cmd = std::process::Command::new("xdg-open");
            cmd.arg(if target.is_dir() {
                target.as_path()
            } else {
                target.parent().ok_or("文件目录无效")?
            });
            cmd
        };
        let status = command.status().map_err(|_| "无法打开文件管理器")?;
        if !cfg!(windows) && !status.success() {
            return Err("无法打开项目位置".to_owned());
        }
        Ok(())
    })
    .await
    .map_err(|_| "文件管理器调用失败")?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reveal_only_existing_project_entries() {
        let root = std::env::temp_dir()
            .canonicalize()
            .unwrap()
            .join(format!("deck-reveal-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let file = root.join("hello 世界.txt");
        fs::write(&file, "test").unwrap();
        assert_eq!(reveal_target(&root, &root).unwrap(), root);
        assert_eq!(reveal_target(&root, &file).unwrap(), file);
        assert!(reveal_target(&root, &root.join("..")).is_err());
        assert!(reveal_target(&root, &root.join("missing")).is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.parent().unwrap(), root.join("external")).unwrap();
            assert!(reveal_target(&root, &root.join("external")).is_err());
            fs::remove_file(root.join("external")).unwrap();
        }
        fs::remove_file(file).unwrap();
        fs::remove_dir(root).unwrap();
    }
    #[test]
    fn project_creation_is_scoped_and_exclusive() {
        let root = std::env::temp_dir()
            .canonicalize()
            .unwrap()
            .join(format!("deck-create-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let base = root.join("Verdent").join("account");
        for name in ["", "..", ".", "../other", "a\\b", "a/b", "a.", " a", "a:b"] {
            assert!(validate(&base, name).is_err());
        }
        assert!(create(&base, &root.join("other")).is_err());
        let path = base.join("测试项目");
        assert_eq!(create(&base, &path).unwrap(), path);
        assert_eq!(validate(&base, "测试项目"), Err("NAME_EXISTS"));
        assert!(create(&base, &path).is_err());
        fs::remove_dir(&path).unwrap();
        fs::remove_dir(&base).unwrap();
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&root, &base).unwrap();
            assert!(create(&base, &path).is_err());
            fs::remove_file(&base).unwrap();
        }
        fs::remove_dir(root.join("Verdent")).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
