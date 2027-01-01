param(
    [string] $ComponentRoot = (Join-Path $env:ProgramFiles 'Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin')
)
$ErrorActionPreference='Stop'
$csc=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$core=Join-Path $ComponentRoot 'Microsoft.Web.WebView2.Core.dll'
$forms=Join-Path $ComponentRoot 'Microsoft.Web.WebView2.WinForms.dll'
$loader=Join-Path $ComponentRoot 'WebView2Loader.dll'
foreach($file in @($csc,$core,$forms,$loader)) {
    if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw "Required local component unavailable: $file"}
}
$out=Join-Path $PSScriptRoot 'OfficeDock.exe'
& $csc /nologo /target:winexe /optimize+ /platform:x64 /codepage:65001 /utf8output /warn:4 /reference:System.dll /reference:System.Core.dll /reference:System.Runtime.Serialization.dll /reference:System.Xml.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$core" "/reference:$forms" "/out:$out" (Join-Path $PSScriptRoot 'Program.cs') (Join-Path $PSScriptRoot 'DockForm.cs') (Join-Path $PSScriptRoot 'WindowBar.cs') (Join-Path $PSScriptRoot 'AgentOrb.cs') (Join-Path $PSScriptRoot 'EdgeArt.cs') (Join-Path $PSScriptRoot 'WindowSettings.cs') (Join-Path $PSScriptRoot 'FloatingWindow.cs')
if($LASTEXITCODE -ne 0){throw "Compilation failed."}
Get-Item -LiteralPath $out|Select-Object Name,Length,@{n='version';e={$_.VersionInfo.FileVersion}}
