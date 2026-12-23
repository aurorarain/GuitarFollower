"""Build 弦境 安卓精简版 APK without Gradle: aapt2 → javac → d8 → zipalign → apksigner.

Usage: build.py   (writes out/FretFlow-Lite.apk)
Set FRETFLOW_ANDROID_TOOLS to the directory with jdk/, bt/ and pf/.
Set FRETFLOW_ANDROID_WORK to an isolated build tree and FRETFLOW_KEYS to an
existing local signing directory (fretflow-lite.jks and password.txt).
"""
import os, shutil, subprocess, zipfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
T = Path(os.environ.get('FRETFLOW_ANDROID_TOOLS',r'D:\TestForAI\Tools\AndroidBuild'))
JDK = next(p for p in (T/'jdk').iterdir() if (p/'bin/javac.exe').is_file())
BT = T / 'bt' / 'android-14'
JAR = T / 'pf' / 'android-34' / 'android.jar'
WEB = HERE.parent / '弦境便携版/FretFlow/web'
ICON = HERE.parent / 'Project/desktop/mark.ico'
KEYS = Path(os.environ.get('FRETFLOW_KEYS',Path.home()/'.fretflow-keys'))
KS = KEYS / 'fretflow-lite.jks'
PASSWORD = KEYS / 'password.txt'
if not KS.is_file() or not PASSWORD.is_file():
    raise SystemExit('Existing signing files are required. No new key was created.')
VERSION, CODE = '2.2.0-lite', 3
WORK = Path(os.environ.get('FRETFLOW_ANDROID_WORK', HERE))
B = WORK / 'build'
OUT = WORK / 'out'
env = dict(os.environ, JAVA_HOME=str(JDK), PATH=str(JDK / 'bin') + os.pathsep + os.environ['PATH'])
def run(*a):
    print('>', Path(a[0]).name, flush=True)
    proc = subprocess.run([str(x) for x in a], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          creationflags=subprocess.CREATE_NO_WINDOW | subprocess.BELOW_NORMAL_PRIORITY_CLASS)
    if proc.stdout:
        print(proc.stdout.decode('utf-8', 'replace').strip())
    proc.check_returncode()

shutil.rmtree(B, ignore_errors=True)
for d in ('res/drawable-nodpi', 'assets', 'gen', 'classes', 'dex'):
    (B / d).mkdir(parents=True, exist_ok=True)
OUT.mkdir(exist_ok=True)

# icon from the desktop mark
im = Image.open(ICON)
best = max(getattr(im, 'ico').sizes(), key=lambda s: s[0]) if hasattr(im, 'ico') else im.size
im.size = best
im.convert('RGBA').resize((192, 192), Image.LANCZOS).save(B / 'res/drawable-nodpi/icon.png')

# web: the desktop page plus the Android host
shutil.copytree(WEB, B / 'assets' / 'web')
licenses = B / 'assets' / 'licenses'
licenses.mkdir()
for name in ('Big-Rusty-Drums','VSCO2-piano-violin','FluidR3-GM','instrument','manrope','Lucide','Three'):
    shutil.copy(WEB.parent / 'licenses' / (name + '.txt'), licenses)
for f in ('android.js', 'android.css'):
    shutil.copy(HERE / 'web-android' / f, B / 'assets' / 'web' / f)
idx = B / 'assets' / 'web' / 'index.html'
html = idx.read_text('utf8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n  <link rel="stylesheet" href="android.css">', 1)
html = html.replace('<script src="startup.js"></script>', '<script src="android.js"></script>\n  <script src="startup.js"></script>', 1)
assert 'android.js' in html and 'android.css' in html
idx.write_text(html, 'utf8')

run(BT / 'aapt2.exe', 'compile', '--dir', B / 'res', '-o', B / 'res.zip')
run(BT / 'aapt2.exe', 'link', '-I', JAR, '--manifest', HERE / 'AndroidManifest.xml', '-o', B / 'base.apk',
    '--java', B / 'gen', '-A', B / 'assets', '-0', 'mp3', '-0', 'glb', '-0', 'woff2',
    '--min-sdk-version', '24', '--target-sdk-version', '34', '--version-code', CODE, '--version-name', VERSION, B / 'res.zip')
srcs = [str(p) for p in (HERE / 'src').rglob('*.java')] + [str(p) for p in (B / 'gen').rglob('*.java')]
run(JDK / 'bin' / 'javac.exe', '-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-cp', JAR, '-d', B / 'classes', *srcs)
classes = [str(p) for p in (B / 'classes').rglob('*.class')]
run(BT / 'd8.bat', '--release', '--min-api', '24', '--lib', JAR, '--output', B / 'dex', *classes)
# Rewrite the archive in one pass (appending in place leaves headers zipalign complains about).
with zipfile.ZipFile(B / 'base.apk') as src, zipfile.ZipFile(B / 'unaligned.apk', 'w') as dst:
    for info in src.infolist():
        dst.writestr(zipfile.ZipInfo(info.filename, info.date_time), src.read(info), compress_type=info.compress_type)
    dst.write(B / 'dex' / 'classes.dex', 'classes.dex', compress_type=zipfile.ZIP_DEFLATED)
run(BT / 'zipalign.exe', '-f', '-p', '4', B / 'unaligned.apk', B / 'aligned.apk')
apk = OUT / 'FretFlow-Lite.apk'
# The store and entry share one password. Reusing a file twice reads a second line.
run(BT / 'apksigner.bat', 'sign', '--ks', KS, '--ks-key-alias', 'fretflow', '--ks-pass', 'file:' + str(PASSWORD),
    '--out', apk, B / 'aligned.apk')
run(BT / 'apksigner.bat', 'verify', '--print-certs', apk)
print('apk', apk, apk.stat().st_size)
