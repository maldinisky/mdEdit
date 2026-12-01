mod menu;
#[cfg(windows)]
mod taskbar_icon;

use tauri::{Emitter, Manager};

/// 从命令行参数中挑出存在的文件路径（例如双击 .md 文件打开），相对路径按 `cwd` 解析为绝对路径。
fn file_args<I: IntoIterator<Item = String>>(args: I, cwd: &std::path::Path) -> Vec<String> {
    args.into_iter()
        .filter(|arg| !arg.starts_with('-'))
        .filter_map(|arg| {
            let p = std::path::Path::new(&arg);
            let abs = if p.is_absolute() { p.to_path_buf() } else { cwd.join(p) };
            abs.is_file().then(|| abs.to_string_lossy().into_owned())
        })
        .collect()
}

/// 返回启动时通过命令行传入的文件路径，供前端在初始化后读取。
#[tauri::command]
fn startup_files() -> Vec<String> {
    let cwd = std::env::current_dir().unwrap_or_default();
    file_args(std::env::args().skip(1), &cwd)
}

/// 前端切换界面语言后调用：按新语言重建原生菜单。
#[tauri::command]
fn set_menu_language(app: tauri::AppHandle, lang: String) -> Result<(), String> {
    let menu = menu::build(&app, menu::Lang::parse(&lang)).map_err(|e| e.to_string())?;
    app.set_menu(menu).map_err(|e| e.to_string())?;
    Ok(())
}

/// 启动时的菜单语言：优先读取用户上次保存的设置（plugin-store 的 settings.json），
/// 没有则跟随系统。这样菜单在前端加载完成之前就已经是正确的语言。
fn initial_language(app: &tauri::AppHandle) -> menu::Lang {
    app.path()
        .app_data_dir()
        .ok()
        .and_then(|dir| std::fs::read_to_string(dir.join("settings.json")).ok())
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|v| v["settings"]["language"].as_str().map(menu::Lang::parse))
        .unwrap_or_else(menu::Lang::system)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 必须最先注册：第二个实例启动时把参数转发给已运行实例并退出
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
                let files = file_args(args.into_iter().skip(1), std::path::Path::new(&cwd));
                if !files.is_empty() {
                    let _ = window.emit("open-files", files);
                }
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_os::init())
        .invoke_handler(tauri::generate_handler![startup_files, set_menu_language])
        .setup(|app| {
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(hwnd) = window.hwnd() {
                    taskbar_icon::apply(hwnd.0 as *mut std::ffi::c_void);
                }
            }
            let menu = menu::build(app.handle(), initial_language(app.handle()))?;
            app.set_menu(menu)?;
            app.on_menu_event(|app, event| {
                let id = event.id().0.clone();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.emit("menu", id);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
