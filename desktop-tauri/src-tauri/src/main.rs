#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Deserialize;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri::webview::NewWindowResponse;

#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const LOCKDOWN_INIT_SCRIPT: &str = r#"
(function () {
  window.addEventListener('keydown', function (ev) {
    var k = String(ev.key || '').toLowerCase();
    var ctrl = ev.ctrlKey || ev.metaKey;
    if (
      k === 'f12' ||
      (ctrl && ev.shiftKey && (k === 'i' || k === 'j' || k === 'c')) ||
      (ctrl && k === 'u')
    ) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }, true);

  window.addEventListener('contextmenu', function (ev) {
    var el = ev.target;
    var editable = !!(
      el &&
      (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.isContentEditable ||
        (el.closest && el.closest('input, textarea, [contenteditable="true"]')))
    );
    var hasSel = Boolean(window.getSelection && String(window.getSelection()).trim().length > 0);
    if (!editable && !hasSel) {
      ev.preventDefault();
    }
  }, true);
})();
"#;

#[derive(Deserialize)]
struct ReadyPayload {
    url: String,
    port: u16,
}

#[cfg(windows)]
fn to_wide_null(s: &str) -> Vec<u16> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn open_external_url(url: &str) {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let op = to_wide_null("open");
    let target = to_wide_null(url);
    unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            target.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[cfg(not(windows))]
fn open_external_url(_url: &str) {}

#[cfg(windows)]
fn show_error_dialog(title: &str, message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let t = to_wide_null(title);
    let m = to_wide_null(message);
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            m.as_ptr(),
            t.as_ptr(),
            MB_OK | MB_ICONERROR,
        );
    }
}

#[cfg(not(windows))]
fn show_error_dialog(title: &str, message: &str) {
    eprintln!("{}: {}", title, message);
}

#[cfg(windows)]
struct JobObjectHandle(windows_sys::Win32::Foundation::HANDLE);

#[cfg(windows)]
unsafe impl Send for JobObjectHandle {}

#[cfg(windows)]
impl JobObjectHandle {
    fn create_kill_on_close() -> Option<Self> {
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::JobObjects::{
            CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
            JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        };
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return None;
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let ok = SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            if ok == 0 {
                CloseHandle(job);
                return None;
            }
            Some(Self(job))
        }
    }

    fn assign(&self, child: &Child) {
        use windows_sys::Win32::System::JobObjects::AssignProcessToJobObject;
        unsafe {
            AssignProcessToJobObject(self.0, child.as_raw_handle() as _);
        }
    }
}

#[cfg(windows)]
impl Drop for JobObjectHandle {
    fn drop(&mut self) {
        use windows_sys::Win32::Foundation::CloseHandle;
        unsafe {
            if !self.0.is_null() {
                CloseHandle(self.0);
                self.0 = std::ptr::null_mut();
            }
        }
    }
}

struct SidecarGuard {
    stdin: Option<ChildStdin>,
    child: Option<Child>,
    #[cfg(windows)]
    job: Option<JobObjectHandle>,
}

impl SidecarGuard {
    fn shutdown(&mut self) {
        // Close stdin first to trigger graceful SQLite shutdown in jingji-core.exe
        self.stdin.take();
        if let Some(mut child) = self.child.take() {
            let deadline = Instant::now() + Duration::from_millis(1500);
            loop {
                match child.try_wait() {
                    Ok(Some(_)) => break,
                    Ok(None) if Instant::now() < deadline => {
                        thread::sleep(Duration::from_millis(40));
                    }
                    _ => {
                        let _ = child.kill();
                        let _ = child.wait();
                        break;
                    }
                }
            }
        }
        #[cfg(windows)]
        {
            self.job.take();
        }
    }
}

impl Drop for SidecarGuard {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn locate_core_binary() -> Result<PathBuf, String> {
    let exe_path = std::env::current_exe().map_err(|e| format!("无法获取程序路径: {}", e))?;
    let exe_dir = exe_path
        .parent()
        .ok_or_else(|| "无法解析程序所在目录".to_string())?;

    let candidates = [
        exe_dir.join("jingji-core.exe"),
        exe_dir.join("resources").join("jingji-core.exe"),
        exe_dir
            .join("..")
            .join("..")
            .join("..")
            .join("..")
            .join("dist")
            .join("desktop-core")
            .join("jingji-core.exe"),
    ];
    for c in &candidates {
        if c.is_file() {
            return Ok(c.clone());
        }
    }
    Err(format!(
        "未找到核心运行组件 jingji-core.exe。\n请确认已完整解压压缩包（勿在压缩软件内直接双击运行）。\n查找目录：{}",
        exe_dir.display()
    ))
}

fn spawn_core_sidecar(core_path: &Path) -> Result<(ReadyPayload, SidecarGuard), String> {
    let mut cmd = Command::new(core_path);
    cmd.arg("--port=0").arg("--exit-on-stdin-close");

    // Forward safe CLI args (--data-dir=...); only allow --auth-origin in debug builds
    for arg in std::env::args().skip(1) {
        if arg.starts_with("--data-dir=") {
            cmd.arg(arg);
        } else if cfg!(debug_assertions) && arg.starts_with("--auth-origin=") {
            cmd.arg(arg);
        }
    }

    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("无法启动核心服务 jingji-core.exe: {}", e))?;

    #[cfg(windows)]
    let job = {
        let j = JobObjectHandle::create_kill_on_close();
        if let Some(ref handle) = j {
            handle.assign(&child);
        }
        j
    };

    let stdin = child.stdin.take();
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法接管核心服务输出流".to_string())?;
    let stderr = child.stderr.take();

    let (tx, rx) = mpsc::channel::<Result<ReadyPayload, String>>();
    let tx_err = tx.clone();

    thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            if let Some(json_str) = line.strip_prefix("JINGJI_READY ") {
                if let Ok(payload) = serde_json::from_str::<ReadyPayload>(json_str.trim()) {
                    let _ = tx.send(Ok(payload));
                    return;
                }
            }
        }
    });

    if let Some(err_stream) = stderr {
        thread::spawn(move || {
            let reader = BufReader::new(err_stream);
            let mut fatal_lines = Vec::new();
            for line in reader.lines().map_while(Result::ok) {
                if line.starts_with("JINGJI_FATAL ") {
                    fatal_lines.push(line);
                    let _ = tx_err.send(Err(fatal_lines.join("\n")));
                    return;
                }
                if fatal_lines.len() < 8 {
                    fatal_lines.push(line);
                }
            }
        });
    }

    let ready = match rx.recv_timeout(Duration::from_secs(18)) {
        Ok(Ok(payload)) => payload,
        Ok(Err(err_msg)) => {
            let mut guard = SidecarGuard {
                stdin,
                child: Some(child),
                #[cfg(windows)]
                job,
            };
            guard.shutdown();
            return Err(format!("核心服务启动失败：\n{}", err_msg));
        }
        Err(_) => {
            let mut guard = SidecarGuard {
                stdin,
                child: Some(child),
                #[cfg(windows)]
                job,
            };
            guard.shutdown();
            return Err("核心服务启动超时，请检查是否被安全软件拦截".to_string());
        }
    };

    Ok((
        ready,
        SidecarGuard {
            stdin,
            child: Some(child),
            #[cfg(windows)]
            job,
        },
    ))
}

fn resolve_webview_data_dir() -> Option<PathBuf> {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = PathBuf::from(local_app_data).join("JingJiPrompts").join("webview2");
        let _ = std::fs::create_dir_all(&dir);
        return Some(dir);
    }
    None
}

fn is_local_app_url(url: &Url, local_port: u16) -> bool {
    url.scheme() == "http"
        && matches!(url.host_str(), Some("127.0.0.1") | Some("localhost"))
        && url.port() == Some(local_port)
}

fn main() {
    let core_path = match locate_core_binary() {
        Ok(p) => p,
        Err(msg) => {
            show_error_dialog("镜集 · 启动失败", &msg);
            std::process::exit(1);
        }
    };

    let (ready, sidecar_guard) = match spawn_core_sidecar(&core_path) {
        Ok(pair) => pair,
        Err(msg) => {
            show_error_dialog("镜集 · 启动失败", &msg);
            std::process::exit(1);
        }
    };

    let parsed_url = match Url::parse(&ready.url) {
        Ok(u) => u,
        Err(e) => {
            show_error_dialog("镜集 · 启动失败", &format!("本地服务地址无效: {}", e));
            std::process::exit(1);
        }
    };
    let local_port = ready.port;
    let shared_sidecar = Arc::new(Mutex::new(sidecar_guard));
    let setup_sidecar = Arc::clone(&shared_sidecar);
    let cleanup_sidecar = Arc::clone(&shared_sidecar);

    let app = tauri::Builder::default()
        .setup(move |app| {
            let mut builder = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(parsed_url.clone()),
            )
            .title("镜集 · 本地提示词设定工作台")
            .inner_size(1360.0, 860.0)
            .min_inner_size(720.0, 520.0)
            .center()
            .resizable(true);

            if let Some(wv_dir) = resolve_webview_data_dir() {
                builder = builder.data_directory(wv_dir);
            }

            if !cfg!(debug_assertions) {
                builder = builder.initialization_script(LOCKDOWN_INIT_SCRIPT);
            }

            builder = builder
                .on_navigation(move |url| {
                    if is_local_app_url(url, local_port) {
                        return true;
                    }
                    if matches!(url.scheme(), "about" | "blob" | "data") {
                        return true;
                    }
                    if matches!(url.scheme(), "https" | "http" | "mailto") {
                        open_external_url(url.as_str());
                    }
                    false
                })
                .on_new_window(move |url, _features| {
                    if matches!(url.scheme(), "https" | "http" | "mailto") {
                        open_external_url(url.as_str());
                    }
                    NewWindowResponse::Deny
                });

            if let Err(err) = builder.build() {
                if let Ok(mut g) = setup_sidecar.lock() {
                    g.shutdown();
                }
                show_error_dialog(
                    "镜集 · 窗口初始化失败",
                    &format!(
                        "无法初始化桌面 WebView2 窗口（请确认系统已安装 Microsoft Edge WebView2 Runtime 且在正常桌面会话中运行）：\n{}",
                        err
                    ),
                );
                std::process::exit(1);
            }
            Ok(())
        })
        .build(tauri::generate_context!());

    let app = match app {
        Ok(a) => a,
        Err(e) => {
            if let Ok(mut g) = shared_sidecar.lock() {
                g.shutdown();
            }
            show_error_dialog("镜集 · 窗口初始化失败", &format!("无法创建桌面窗口（请确认系统已安装 WebView2 Runtime）：\n{}", e));
            std::process::exit(1);
        }
    };

    app.run(move |_handle, event| {
        if let RunEvent::Exit = event {
            if let Ok(mut g) = cleanup_sidecar.lock() {
                g.shutdown();
            }
        }
    });
}
