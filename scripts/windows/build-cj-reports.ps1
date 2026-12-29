$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$fx=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$dir=Join-Path $env:LOCALAPPDATA 'FlowHome/CJ'
$source=Join-Path $PSScriptRoot 'FlowHomeCJ.cs'
$manifest=Join-Path $project 'reports/commerce/cj-reports.local.json'
$next=Join-Path $dir ('flowhome-reports-'+[guid]::NewGuid().ToString('N')+'.exe')
& "$fx/csc.exe" /nologo /optimize+ /target:winexe /platform:x64 /codepage:65001 /out:"$next" /reference:"$fx/WPF/PresentationCore.dll" /reference:"$fx/WPF/PresentationFramework.dll" /reference:"$fx/WPF/WindowsBase.dll" /reference:System.Xaml.dll /reference:System.Net.Http.dll /reference:System.Xml.Linq.dll /reference:System.Web.Extensions.dll "$source"
if ($LASTEXITCODE -ne 0) { throw 'Compilation failed' }
$status=(& $next --status | Out-String | ConvertFrom-Json)
if ($status.stored -ne $true) {throw 'CJ client is not enrolled'}
$cfg=@{ file=[IO.Path]::GetFileName($next); sha256=(Get-FileHash -LiteralPath $next -Algorithm SHA256).Hash.ToLowerInvariant(); source=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant() }
[IO.File]::WriteAllText($manifest,($cfg | ConvertTo-Json))
Write-Output 'Verified local reporting client. Original client unchanged.'
