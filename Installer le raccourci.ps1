# Crée un raccourci "Letterboxd Stats" sur le Bureau et dans le menu Démarrer.
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
node "$dir\tools\make-icon.mjs" | Out-Null
$sh = New-Object -ComObject WScript.Shell
$targets = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs')
)
foreach ($t in $targets) {
  $lnk = $sh.CreateShortcut((Join-Path $t 'Letterboxd Stats.lnk'))
  $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $lnk.Arguments = "`"$dir\Letterboxd Stats.vbs`""
  $lnk.WorkingDirectory = $dir
  $lnk.IconLocation = "$dir\public\icon.ico"
  $lnk.Description = 'Analyse de mon journal Letterboxd'
  $lnk.Save()
}
Write-Host "Raccourci 'Letterboxd Stats' cree sur le Bureau et dans le menu Demarrer."
