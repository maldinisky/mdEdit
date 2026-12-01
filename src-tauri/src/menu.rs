use tauri::menu::{
    CheckMenuItemBuilder, Menu, MenuBuilder, MenuItem, MenuItemBuilder, PredefinedMenuItem,
    SubmenuBuilder,
};
use tauri::{AppHandle, Runtime};

/// 界面语言。取值与前端 `src/i18n` 的 `Locale` 一致（"zh" / "en"）。
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Lang {
    Zh,
    En,
}

impl Lang {
    pub fn parse(code: &str) -> Self {
        if code.to_ascii_lowercase().starts_with("zh") {
            Lang::Zh
        } else {
            Lang::En
        }
    }

    /// 系统界面语言；取不到时按中文处理
    pub fn system() -> Self {
        sys_locale::get_locale().map_or(Lang::Zh, |l| Lang::parse(&l))
    }
}

/// 按当前语言二选一
fn tr(lang: Lang, zh: &'static str, en: &'static str) -> &'static str {
    match lang {
        Lang::Zh => zh,
        Lang::En => en,
    }
}

/// 菜单项 id 与前端 `src/services/actions.ts` 中的 `ActionId` 一一对应。
///
/// 快捷键处理策略：
/// - Windows / Linux：WebView 同样能收到按键，若菜单再注册真实加速键会触发两次，
///   因此只把快捷键文字追加到标签（`\t` 后的文字由系统右对齐显示），实际由前端处理。
/// - macOS：菜单快捷键由系统接管、WebView 收不到，必须注册真实加速键。
fn item<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    label: &str,
    shortcut: Option<&str>,
) -> tauri::Result<MenuItem<R>> {
    let mut builder = MenuItemBuilder::with_id(id, label);
    if let Some(sc) = shortcut {
        if cfg!(target_os = "macos") {
            builder = builder.accelerator(sc);
        } else {
            let display = sc.replace("CmdOrCtrl", "Ctrl");
            builder = MenuItemBuilder::with_id(id, format!("{label}\t{display}"));
        }
    }
    builder.build(app)
}

pub fn build<R: Runtime>(app: &AppHandle<R>, lang: Lang) -> tauri::Result<Menu<R>> {
    let t = |zh: &'static str, en: &'static str| tr(lang, zh, en);

    let file = SubmenuBuilder::new(app, t("文件(&F)", "&File"))
        .item(&item(app, "file.new", t("新建", "New"), Some("CmdOrCtrl+N"))?)
        .item(&item(app, "file.open", t("打开...", "Open..."), Some("CmdOrCtrl+O"))?)
        .item(&item(app, "file.recent", t("最近打开...", "Open Recent..."), Some("CmdOrCtrl+Shift+O"))?)
        .separator()
        .item(&item(app, "file.save", t("保存", "Save"), Some("CmdOrCtrl+S"))?)
        .item(&item(app, "file.saveAs", t("另存为...", "Save As..."), Some("CmdOrCtrl+Shift+S"))?)
        .item(&item(app, "file.saveAll", t("全部保存", "Save All"), Some("CmdOrCtrl+Alt+S"))?)
        .separator()
        .item(&item(app, "file.exportPdf", t("导出为 PDF...", "Export as PDF..."), None)?)
        .item(&item(app, "file.exportHtml", t("导出为 HTML...", "Export as HTML..."), None)?)
        .item(&item(app, "file.print", t("打印...", "Print..."), Some("CmdOrCtrl+P"))?)
        .separator()
        .item(&item(app, "file.close", t("关闭标签页", "Close Tab"), Some("CmdOrCtrl+W"))?)
        .separator()
        .item(&item(app, "app.settings", t("设置...", "Settings..."), Some("CmdOrCtrl+,"))?)
        .item(&PredefinedMenuItem::quit(app, Some(t("退出", "Exit")))?)
        .build()?;

    let edit = SubmenuBuilder::new(app, t("编辑(&E)", "&Edit"))
        .item(&PredefinedMenuItem::undo(app, Some(t("撤销", "Undo")))?)
        .item(&PredefinedMenuItem::redo(app, Some(t("重做", "Redo")))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, Some(t("剪切", "Cut")))?)
        .item(&PredefinedMenuItem::copy(app, Some(t("复制", "Copy")))?)
        .item(&PredefinedMenuItem::paste(app, Some(t("粘贴", "Paste")))?)
        .item(&PredefinedMenuItem::select_all(app, Some(t("全选", "Select All")))?)
        .separator()
        .item(&item(app, "edit.find", t("查找", "Find"), Some("CmdOrCtrl+F"))?)
        .item(&item(app, "edit.replace", t("替换", "Replace"), Some("CmdOrCtrl+H"))?)
        .build()?;

    // 语言名称始终用各自的语言书写，切错了也能认出来
    let language = SubmenuBuilder::new(app, t("语言 (Language)", "Language (语言)"))
        .item(
            &CheckMenuItemBuilder::with_id("view.langZh", "简体中文")
                .checked(lang == Lang::Zh)
                .build(app)?,
        )
        .item(
            &CheckMenuItemBuilder::with_id("view.langEn", "English")
                .checked(lang == Lang::En)
                .build(app)?,
        )
        .build()?;

    let view = SubmenuBuilder::new(app, t("视图(&V)", "&View"))
        .item(&item(
            app,
            "view.toggleMode",
            t("切换 所见即所得 / 源码", "Toggle WYSIWYG / Source"),
            Some("CmdOrCtrl+/"),
        )?)
        .item(&item(app, "view.toggleSidebar", t("切换侧边栏", "Toggle Sidebar"), Some("CmdOrCtrl+B"))?)
        .separator()
        .item(&item(app, "view.themeLight", t("浅色主题", "Light Theme"), None)?)
        .item(&item(app, "view.themeDark", t("深色主题", "Dark Theme"), None)?)
        .item(&item(app, "view.themeSystem", t("跟随系统", "Use System Theme"), None)?)
        .separator()
        .item(&language)
        .separator()
        .item(&item(app, "view.nextTab", t("下一个标签页", "Next Tab"), Some("Ctrl+Tab"))?)
        .item(&item(app, "view.prevTab", t("上一个标签页", "Previous Tab"), Some("Ctrl+Shift+Tab"))?)
        .build()?;

    let help = SubmenuBuilder::new(app, t("帮助(&H)", "&Help"))
        .item(&item(app, "help.about", t("关于 mdEdit", "About mdEdit"), None)?)
        .build()?;

    MenuBuilder::new(app)
        .items(&[&file, &edit, &view, &help])
        .build()
}
