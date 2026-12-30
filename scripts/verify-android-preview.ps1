param(
  [string] $Stage = "$PSScriptRoot/../.opencode/.tmp/android694",
  [string] $ApkPath,
  [string] $Web = "$PSScriptRoot/../.opencode/.tmp/android694/preview"
)
$ErrorActionPreference='Stop'
$apk = if ($ApkPath) { (Resolve-Path -LiteralPath $ApkPath).Path } else { (Resolve-Path "$Stage/android/app/build/outputs/apk/debug/app-debug.apk").Path }
$bt = "$env:ANDROID_HOME/build-tools/35.0.0"
& "$bt/apksigner.bat" verify --verbose $apk
if ($LASTEXITCODE) { throw 'APK signature failed' }
& "$bt/zipalign.exe" -c -P 16 4 $apk
if ($LASTEXITCODE) { throw 'APK alignment failed' }
$meta = & "$bt/aapt.exe" dump badging $apk
if (!($meta -match "versionCode='694'") -or $LASTEXITCODE -or !($meta -match "package: name='com.livenotepad.app.preview'") -or !($meta -match "launchable-activity: name='com.livenotepad.app.MainActivity'")) { throw 'Bad preview identity' }
$meta | Select-String '^(package:|sdkVersion:|targetSdkVersion:|application-label:|launchable-activity:)'
$env:PYTHONUTF8=1
@"
from pathlib import Path
from zipfile import ZipFile
import json, re
web = Path(r'$Web')
with ZipFile(r'$apk') as z:
    assert z.testzip() is None
    assert len(z.namelist()) == len(set(z.namelist()))
    prefix = 'assets/public/'
    assets = {name[len(prefix):] for name in z.namelist() if name.startswith(prefix)}
    expected = {'sw.js'} | set(re.findall(r"^\s*'\./([\w./-]+)',?\s*$",(web/'sw.js').read_text(encoding='utf8'),re.M))
    assert assets == expected | {'cordova.js','cordova_plugins.js'}, assets ^ expected
    for name in expected:
        assert (web/name).read_bytes() == z.read(prefix+name), name
    assert z.read(prefix+'js/guardian-key.js').strip() == b"export const GUARDIAN_KEY_B64 = '';"
    assert json.loads(z.read('assets/capacitor.config.json'))['loggingBehavior']=='none'
    assert any(b'NotebookFiles;' in z.read(f) for f in z.namelist() if f.endswith('.dex'))
    assert any(b'NotebookPrefs;' in z.read(f) for f in z.namelist() if f.endswith('.dex'))
    assert b'v0.69-preview.4' in z.read(prefix+'index.html')
    print(len(expected),'assets match, empty key stub, native export present')
"@ | python -
if ($LASTEXITCODE) { throw 'APK contents failed' }
Get-FileHash $apk | Select-Object -ExpandProperty Hash
