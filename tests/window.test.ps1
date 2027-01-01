param(
    [string] $ComponentRoot=(Join-Path $env:ProgramFiles 'Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin'),
    [string] $Preview=$env:OFFICE_PREVIEW
)
$ErrorActionPreference='Stop'
$csc=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$core=Join-Path $ComponentRoot 'Microsoft.Web.WebView2.Core.dll'
$forms=Join-Path $ComponentRoot 'Microsoft.Web.WebView2.WinForms.dll'
$path=Join-Path (Split-Path -Parent $PSScriptRoot) 'dock'
$files=@('Program.cs','DockForm.cs','WindowBar.cs','AgentOrb.cs','EdgeArt.cs','WindowSettings.cs','FloatingWindow.cs') | ForEach-Object {Join-Path $path $_}
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('pixel-office-ui-'+[Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($tmp)
$out=Join-Path $tmp 'WindowChecks.exe'
& $csc /nologo /target:exe /main:PixelOffice.WindowChecks /optimize+ /platform:x64 /codepage:65001 /utf8output /warn:4 /reference:System.dll /reference:System.Core.dll /reference:System.Runtime.Serialization.dll /reference:System.Xml.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$core" "/reference:$forms" "/out:$out" $files (Join-Path $PSScriptRoot 'WindowChecks.cs') (Join-Path $PSScriptRoot 'EdgeChecks.cs')
if($LASTEXITCODE -ne 0){throw 'Window test compilation failed'}
if($Preview){
    [void][IO.Directory]::CreateDirectory($Preview)
    & $out $ComponentRoot $tmp $Preview
}else{& $out $ComponentRoot $tmp}
if($LASTEXITCODE -ne 0){throw 'Window tests failed'}
foreach($f in @('WindowChecks.exe','settings.json','probe-24685.local.json','probe-24686.local.json')){
    $testFile=Join-Path $tmp $f
    if(Test-Path -LiteralPath $testFile -PathType Leaf){Remove-Item -LiteralPath $testFile}
}
[IO.Directory]::Delete($tmp,$false)
