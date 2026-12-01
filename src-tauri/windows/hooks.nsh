; NSIS installer hooks for mdEdit. Keep this file ASCII-only: NSIS reads included
; files in the system code page unless they carry a BOM.
;
; Why: upgrading overwrites mdedit.exe in place. Explorer keys its icon cache by
; path, so desktop / Start menu shortcuts keep showing the previous icon until the
; cache is flushed. Tauri's template defines a macro for this but never calls it.
;
; SHCNE_ASSOCCHANGED (0x08000000) with SHCNF_IDLIST | SHCNF_FLUSH (0x1000) makes
; Explorer rebuild its icon cache. Verified on Windows 11: SHCNE_UPDATEITEM on the
; exe and on the .lnk files does NOT refresh the icon; this call does.

!macro NSIS_HOOK_POSTINSTALL
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)'
!macroend
