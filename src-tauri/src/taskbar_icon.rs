//! 给窗口显式设置大图标（ICON_BIG）。
//!
//! Tauri 只设置小图标（标题栏用）。任务栏按钮要的是大图标，窗口没有时 Windows 会退回去
//! 按 exe 路径查外壳图标缓存，而覆盖安装后缓存里往往还是旧图标。显式设置后任务栏直接
//! 用窗口给的图标，不再经过缓存。

use std::ffi::c_void;

const WM_SETICON: u32 = 0x0080;
const ICON_BIG: usize = 1;
const IMAGE_ICON: u32 = 1;
const SM_CXICON: i32 = 11;
const SM_CYICON: i32 = 12;

#[link(name = "user32")]
unsafe extern "system" {
    fn SendMessageW(hwnd: *mut c_void, msg: u32, wparam: usize, lparam: isize) -> isize;
    fn LoadImageW(hinst: *mut c_void, name: *const u16, kind: u32, cx: i32, cy: i32, flags: u32) -> *mut c_void;
    fn GetSystemMetrics(index: i32) -> i32;
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetModuleHandleW(name: *const u16) -> *mut c_void;
}

/// 从本程序的资源里按系统大图标尺寸加载应用图标，设为窗口的 ICON_BIG。
/// 失败时什么都不做（任务栏照旧走系统缓存）。
pub fn apply(hwnd: *mut c_void) {
    // MAKEINTRESOURCE：把资源编号直接当作指针值传入
    let resource = tauri::utils::platform::WINDOWS_APP_ICON_RESOURCE_ID as usize as *const u16;
    // SAFETY: 均为普通 Win32 调用；hwnd 来自仍然存活的 Tauri 窗口，
    // 图标句柄在进程生命周期内有效（窗口只有一个，不重复加载，无需释放）。
    unsafe {
        let module = GetModuleHandleW(std::ptr::null());
        let icon = LoadImageW(
            module,
            resource,
            IMAGE_ICON,
            GetSystemMetrics(SM_CXICON),
            GetSystemMetrics(SM_CYICON),
            0,
        );
        if !icon.is_null() {
            SendMessageW(hwnd, WM_SETICON, ICON_BIG, icon as isize);
        }
    }
}
