param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'artifacts')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid version.' }
$out = [IO.Path]::GetFullPath($OutputDirectory)
[IO.Directory]::CreateDirectory($out) | Out-Null
$html = Join-Path $out 'PixelOffice.html'
$zip = Join-Path $out "PixelOffice-v$version-win-x64.zip"
$checksum = Join-Path $out 'SHA256SUMS.txt'
foreach ($file in @($html, $zip, $checksum)) {
    if (Test-Path -LiteralPath $file) { throw "Output exists. Select a clean output directory: $file" }
}
$executable = Join-Path $root 'dock\OfficeDock.exe'
if ((Get-Item -LiteralPath $executable).VersionInfo.FileVersion -ne "$version.0") {
    throw 'Please rebuild the matching optional dock first.'
}
& node (Join-Path $root 'build.cjs')
if ($LASTEXITCODE -ne 0) { throw 'HTML build failed.' }
& node (Join-Path $root 'tests\portable.test.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Check the generated version and local setup.' }
# Explicit allowlist. Do not collect a runtime directory, user settings or WebView2 DLLs.
$names = @(
    'README.md','BUILD.md','CHANGELOG.md','THIRD_PARTY_NOTICES.txt',
    'bridge/configure.cjs','bridge/desktop.cjs','bridge/dock.cjs',
    'bridge/http.cjs','bridge/logs.cjs','bridge/start.vbs','src/reader.js',
    'docs/实时连接.md','docs/验收记录.md','docs/界面预览.png','dist/像素办公室.html',
    'docs/跟随 Codex.png','docs/自由悬浮.png','docs/收起悬浮窗.png',
    'docs/个性化.png','docs/贴边悬浮球.png','docs/机甲停靠舱.png',
    'examples/office-demo.json'
)
$entries = [ordered]@{}
foreach ($name in $names) { $entries[$name]=Join-Path $root $name }
$entries['optional/OfficeDock.exe']=$executable
foreach ($file in $entries.Values) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing file: $file" }
    if ((Get-Item -LiteralPath $file).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Unexpected link: $file"
    }
}
$archive = [IO.Compression.ZipFile]::Open($zip,[IO.Compression.ZipArchiveMode]::Create,[Text.Encoding]::UTF8)
try {
    foreach ($key in $entries.Keys) {
        $entry = $archive.CreateEntry("PixelOffice/$key",[IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero)
        $inputStream = [IO.File]::OpenRead($entries[$key])
        try {
            $outputStream = $entry.Open()
            try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose() }
        } finally { $inputStream.Dispose() }
    }
} finally { $archive.Dispose() }
[IO.File]::Copy($entries['dist/像素办公室.html'],$html,$false)
$lines = foreach ($file in @($html,$zip)) {
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $([IO.Path]::GetFileName($file))"
}
[IO.File]::WriteAllText($checksum,($lines -join [Environment]::NewLine) + [Environment]::NewLine,[Text.UTF8Encoding]::new($false))
Get-Item -LiteralPath $html,$zip,$checksum | Select-Object Name,Length
