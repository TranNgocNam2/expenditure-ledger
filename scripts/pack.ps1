# Đóng gói mã nguồn thành 1 file zip để mang sang máy khác / đẩy lên GitHub.
# Chạy:  powershell -ExecutionPolicy Bypass -File scripts\pack.ps1
# Chỉ lấy file theo danh sách cho phép -> KHÔNG BAO GIỜ kèm .env (mật khẩu database),
# .test-user.txt, node_modules, dist.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$items = @(
  'index.html', 'styles.css', 'app.js', 'parser.js', 'calc.js', 'sw.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', '_headers',
  'config.example.js', 'config.js', '.env.example', '.gitignore', '.gitattributes',
  'schema.sql', 'reset.sql', 'setup_all.sql', 'migrations', 'scripts', 'tests', '.github',
  'package.json', 'package-lock.json', 'README.md', 'HUONG_DAN_GITHUB.md', 'AGENTS.md', 'CLAUDE.md'
) | Where-Object { Test-Path $_ }

$zip = Join-Path $root 'so-thu-chi-source.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $items -DestinationPath $zip

# Kiểm tra lại: trong zip tuyệt đối không có file bí mật
Add-Type -AssemblyName System.IO.Compression.FileSystem
$names = [System.IO.Compression.ZipFile]::OpenRead($zip).Entries | ForEach-Object { $_.FullName }
$bad = $names | Where-Object { $_ -match '(^|[\\/])\.env$' -or $_ -match 'test-user' -or $_ -match 'node_modules' -or $_ -match 'backup-db-url' -or $_ -match '(^|[\\/])backups[\\/]' }
if ($bad) { Remove-Item $zip -Force; throw "Zip có file bí mật, đã huỷ: $bad" }

Write-Host "OK - Da tao $zip ($($names.Count) file, khong co .env)"
