$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root '启动PA影院.bat'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnkPath = Join-Path $desktop 'PA All Day 价格行为影院.lnk'

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($lnkPath)
$shortcut.TargetPath = $target
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'PA All Day · Al Brooks 价格行为（含 ICT 对照）肌肉记忆影院'
$shortcut.Save()
Write-Host "桌面快捷方式已创建：$lnkPath" -ForegroundColor Green
