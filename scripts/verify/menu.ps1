# 读取指定 mdEdit 进程原生菜单的全部文字（不需要窗口在前台）。
# 用法：powershell -File scripts/verify/menu.ps1 -pathLike "*target\debug*"
param([string]$pathLike = "*target\debug*")

Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public class NativeMenu {
  [DllImport("user32.dll")] public static extern IntPtr GetMenu(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetMenuItemCount(IntPtr hMenu);
  [DllImport("user32.dll")] public static extern IntPtr GetSubMenu(IntPtr hMenu, int pos);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetMenuString(IntPtr hMenu, uint item, StringBuilder s, int max, uint flags);
  [DllImport("user32.dll")] public static extern uint GetMenuState(IntPtr hMenu, uint item, uint flags);
  public static string Dump(IntPtr menu, int depth) {
    var sb = new StringBuilder();
    int n = GetMenuItemCount(menu);
    for (int i = 0; i < n; i++) {
      var text = new StringBuilder(256);
      GetMenuString(menu, (uint)i, text, 256, 0x400);
      uint state = GetMenuState(menu, (uint)i, 0x400);
      if (text.Length == 0) continue;
      sb.Append(new string(' ', depth * 2));
      sb.Append((state & 0x8) != 0 ? "[x] " : "");
      sb.AppendLine(text.ToString().Replace("\t", "  |  "));
      var sub = GetSubMenu(menu, i);
      if (sub != IntPtr.Zero) sb.Append(Dump(sub, depth + 1));
    }
    return sb.ToString();
  }
}
'@

$p = Get-Process mdedit -ErrorAction SilentlyContinue | Where-Object { $_.Path -like $pathLike -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Output "process not found for $pathLike"; exit 1 }
$menu = [NativeMenu]::GetMenu($p.MainWindowHandle)
if ($menu -eq [IntPtr]::Zero) { Write-Output "window has no menu"; exit 1 }
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Write-Output ([NativeMenu]::Dump($menu, 0))
