# Crée les raccourcis "Letterboxd Stats" et "Letterboxd Stats - Widget" sur le Bureau et dans le menu Démarrer.
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
node "$dir\tools\make-icon.mjs" | Out-Null
$sh = New-Object -ComObject WScript.Shell
$targets = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs')
)
$links = @(
  @{ Name = 'Letterboxd Stats'; Args = ''; Desc = 'Analyse de mon journal Letterboxd' },
  @{ Name = 'Letterboxd Stats - Widget'; Args = ' --widget'; Desc = 'Petit widget : mois en cours, dernier film, idee pour ce soir' }
)
foreach ($t in $targets) {
  foreach ($l in $links) {
    $lnk = $sh.CreateShortcut((Join-Path $t ($l.Name + '.lnk')))
    $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
    $lnk.Arguments = "`"$dir\Letterboxd Stats.vbs`"" + $l.Args
    $lnk.WorkingDirectory = $dir
    $lnk.IconLocation = "$dir\public\icon.ico"
    $lnk.Description = $l.Desc
    $lnk.Save()
  }
}
Write-Host "Raccourcis 'Letterboxd Stats' et 'Letterboxd Stats - Widget' crees sur le Bureau et dans le menu Demarrer."
