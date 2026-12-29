[CmdletBinding()]
param([ValidateSet('Install','Status','Remove')][string]$Operation='Status',[switch]$Monitor)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$config = Get-Content -LiteralPath (Join-Path $project 'data\commerce-cycle.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$name = 'FlowHome - Daily US catalog'
if ($Monitor) { $name = 'FlowHome - V9 CJ reporting' }
$owner = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$hostPath = (Get-Command powershell.exe -CommandType Application | Select-Object -First 1).Source
if ($node.Contains("'") -or $project.Contains("'")) { throw 'Unexpected path.' }
$command = "& '$node' '.\scripts\commerce-cycle.mjs'; exit " + '$LASTEXITCODE'
if ($Monitor) { $command = "& '$node' '.\scripts\commerce-measure.mjs'; exit " + '$LASTEXITCODE' }
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -Command "' + $command + '"'
$existing = Get-ScheduledTask | Where-Object { $_.TaskName -eq $name -and $_.TaskPath -eq '\' }
if ($existing -and ($existing.Actions.Count -ne 1 -or $existing.Actions[0].Execute -ne $hostPath -or
  $existing.Actions[0].Arguments -ne $arguments -or $existing.Actions[0].WorkingDirectory -ne $project)) {
  throw 'A task with this name belongs to a different action or project.'
}
if ($Operation -eq 'Remove') {
  if ($existing) { Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false }
  return
}
if ($Operation -eq 'Install' -and !$existing) {
  if ((Get-TimeZone).Id -ne 'Argentina Standard Time' -or $config.timezone -ne 'America/Argentina/Buenos_Aires' -or $config.intervalHours -ne 24) {
    throw 'Check machine time zone and cadence before installing.'
  }
  $at = [DateTime]::ParseExact($config.runTime, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture)
  $action = New-ScheduledTaskAction -Execute $hostPath -Argument $arguments -WorkingDirectory $project
  $daily = New-ScheduledTaskTrigger -Daily -At $at
  $login = New-ScheduledTaskTrigger -AtLogOn -User $owner
  $principal = New-ScheduledTaskPrincipal -UserId $owner -LogonType Interactive -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
  $triggers = @($daily,$login)
  $description = 'FlowHome local US catalog. Checks due time, skips duplicate downloads and never publishes.'
  if ($Monitor) {
    $reader=(Get-ScheduledTask -TaskName 'FlowHome - Daily US catalog' -TaskPath '\').Actions.WorkingDirectory
    if (!(Test-Path -LiteralPath (Join-Path $reader 'reports/commerce/state.json') -PathType Leaf)) {throw 'Catalog reader unavailable.'}
    $mapping=Join-Path $project 'reports/commerce/market-reader.local.json'
    if (Test-Path -LiteralPath $mapping) {
      if ((Get-Content -LiteralPath $mapping -Raw | ConvertFrom-Json).directory -ne $reader) {throw 'Unexpected market directory.'}
    } else {
      [IO.File]::WriteAllText($mapping,(@{directory=$reader}|ConvertTo-Json))
    }
    if (!(Test-Path -LiteralPath (Join-Path $project 'reports/commerce/cj-reports.local.json') -PathType Leaf)) {throw 'Build the reporting client first.'}
    $triggers=@((New-ScheduledTaskTrigger -Daily -At '10:35'),(New-ScheduledTaskTrigger -Daily -At '22:35'),$login)
    $description='FLOWHOME V9. Private CJ reporting, terms, link verification and catalog refresh. No publication.'
  }
  Register-ScheduledTask -TaskName $name -TaskPath '\' -Principal $principal -Action $action -Trigger $triggers -Settings $settings -Description $description | Out-Null
  $existing = Get-ScheduledTask -TaskName $name -TaskPath '\'
}
if (!$existing) { Write-Output 'not_registered'; return }
$existing | Get-ScheduledTaskInfo | Select-Object TaskName, LastRunTime, LastTaskResult, NextRunTime, NumberOfMissedRuns
