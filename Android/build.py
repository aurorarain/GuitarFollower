"""Build 弦境 安卓精简版 APK without Gradle: aapt2 → javac → d8 → zipalign → apksigner.

Usage: build.py   (writes out/FretFlow-Lite.apk)
Toolchain: D:\\TestForAI\\Tools\\AndroidBuild (JDK 17, build-tools 34, platform android-34).
Keystore: C:\\Users\\SHFY\\.fretflow-keys\\fretflow-lite.jks (keep it: later versions must be signed with it).
"""
import os, re, shutil, subprocess, sys, zipfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
T = Path(r'D:\TestForAI\Tools\AndroidBuild')
JDK = next((T / 'jdk').iterdir())
BT = T / 'bt' / 'android-14'
JAR = T / 'pf' / 'android-34' / 'android.jar'
WEB = Path(r'D:\TestForAI\作品\002-弦境\弦境便携版\FretFlow\web')
ICON = Path(r'D:\TestForAI\作品\002-弦境\Project\desktop\mark.ico')
KEYS = Path(r'C:\Users\SHFY\.fretflow-keys')
KS = KEYS / 'fretflow-lite.jks'
VERSION, CODE = '2.1.0-lite', 2
B = HERE / 'build'
OUT = HERE / 'out'
env = dict(os.environ, JAVA_HOME=str(JDK), PATH=str(JDK / 'bin') + os.pathsep + os.environ['PATH'])
def run(*a):
    print('>', ' '.join(str(x) for x in a)[:160], flush=True)
    subprocess.run([str(x) for x in a], check=True, env=env, creationflags=0x4000)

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
if not KS.is_file():
    KEYS.mkdir(parents=True, exist_ok=True)
    pw = os.urandom(18).hex()
    (KEYS / 'password.txt').write_text(pw, 'ascii')
    run(JDK / 'bin' / 'keytool.exe', '-genkeypair', '-keystore', KS, '-alias', 'fretflow', '-keyalg', 'RSA', '-keysize', '3072',
        '-validity', '10000', '-storepass', pw, '-keypass', pw, '-dname', 'CN=FretFlow, O=FretFlow, C=CN')
pw = (KEYS / 'password.txt').read_text('ascii').strip()
apk = OUT / 'FretFlow-Lite.apk'
run(BT / 'apksigner.bat', 'sign', '--ks', KS, '--ks-key-alias', 'fretflow', '--ks-pass', 'pass:' + pw, '--key-pass', 'pass:' + pw,
    '--out', apk, B / 'aligned.apk')
run(BT / 'apksigner.bat', 'verify', '--print-certs', apk)
print('apk', apk, apk.stat().st_size)
