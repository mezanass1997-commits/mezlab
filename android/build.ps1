# Fabrique l'APK sur Windows. Meme travail que build.sh.
# usage : android\build.ps1 -Java DOSSIER_JDK -Plateforme DOSSIER_ANDROID_35 -Outils DOSSIER_BUILD_TOOLS -Cle CLE_ANDROID.zip -Code 3 -Nom 1.2 -Sortie mezlab.apk
# Le mot de passe de la cle est lu dans le zip par apksigner lui-meme : il n'est jamais affiche.
param([string]$Java, [string]$Plateforme, [string]$Outils, [string]$Cle, [int]$Code, [string]$Nom, [string]$Sortie, [string]$Url = 'https://mezanass1997-commits.github.io/mezlab/')
$ErrorActionPreference = 'Stop'; $ici = $PSScriptRoot; $enc = New-Object Text.UTF8Encoding($false)
$W = Join-Path ([IO.Path]::GetTempPath()) ('mezapk-' + [Guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $W | Out-Null
function Invoke-Tool { param([string]$Exe, [string[]]$A) & $Exe @A; if ($LASTEXITCODE -ne 0) { throw "echec : $([IO.Path]::GetFileName($Exe)) ($LASTEXITCODE)" } }
try {
  $env:JAVA_HOME = $Java; $env:Path = "$Java\bin;$env:Path"; $jar = "$Plateforme\android.jar"
  Copy-Item "$ici\res" "$W\res" -Recurse; $v = "$W\res\values\values.xml"; [IO.File]::WriteAllText($v, [IO.File]::ReadAllText($v).Replace('@URL@', $Url), $enc)
  Invoke-Tool "$Outils\aapt2.exe" @('compile', '--dir', "$W\res", '-o', "$W\res.zip")
  Invoke-Tool "$Outils\aapt2.exe" @('link', '-I', $jar, '--manifest', "$ici\AndroidManifest.xml", '--min-sdk-version', '26', '--target-sdk-version', '35', '--version-code', "$Code", '--version-name', $Nom, '--java', "$W\gen", '-o', "$W\a.apk", "$W\res.zip")
  New-Item -ItemType Directory "$W\cls", "$W\dex" | Out-Null
  Invoke-Tool "$Java\bin\javac.exe" (@('-nowarn', '-encoding', 'UTF-8', '-source', '11', '-target', '11', '-classpath', $jar, '-d', "$W\cls") + @(Get-ChildItem "$ici\src", "$W\gen" -Recurse -Filter *.java | ForEach-Object FullName))
  Invoke-Tool "$Outils\d8.bat" (@('--release', '--min-api', '26', '--lib', $jar, '--output', "$W\dex") + @(Get-ChildItem "$W\cls" -Recurse -Filter *.class | ForEach-Object FullName))
  Push-Location "$W\dex"; try { Invoke-Tool "$Outils\aapt.exe" @('add', "$W\a.apk", 'classes.dex') } finally { Pop-Location }
  Invoke-Tool "$Outils\zipalign.exe" @('-f', '4', "$W\a.apk", "$W\b.apk")
  Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($Cle, "$W\cle")
  Invoke-Tool "$Outils\apksigner.bat" @('sign', '--ks', "$W\cle\cle-android.p12", '--ks-type', 'PKCS12', '--ks-pass', "file:$W\cle\mot-de-passe.txt", '--out', "$W\c.apk", "$W\b.apk")
  Copy-Item "$W\c.apk" $Sortie -Force; "fait : $Sortie ($((Get-Item $Sortie).Length) octets)"
} finally { Remove-Item $W -Recurse -Force -Confirm:$false }
