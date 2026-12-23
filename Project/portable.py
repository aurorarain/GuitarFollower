"""Build a standard UTF-8 ZIP or compare a separately extracted copy with its manifest."""
from pathlib import Path
from argparse import ArgumentParser
import hashlib, json, os, stat, tempfile, zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FOLDER = '弦境便携版'
VERSION = '2.2.0'
# One folder per version holds everything published for it: the Windows ZIP,
# the Android ZIP and the two in-app update assets. File names match GitHub.
RELEASE = ROOT / '发布' / VERSION
ARCHIVE = RELEASE / f'FretFlow-{VERSION}-Windows-x64-Portable.zip'
# Assets for in-app updates (desktop/Updater.cs); upload them with the full ZIP.
UPDATES = RELEASE
NOTES = HERE / '更新说明.txt'
# Large, rarely changing files. A change here makes the app ask for the full ZIP.
CORE = ('FretFlow/runtime/', 'FretFlow/WebView2/', 'FretFlow/bin/', 'FretFlow/models/guitar.onnx')
MANIFEST = HERE / 'checks/portable.json'
REQUIRED = [
    '启动弦境.exe', '使用说明.txt', '练习素材/木吉他片段.mp4',
    'FretFlow/web/index.html', 'FretFlow/web/assets/midnight.glb',
    'FretFlow/web/songs.js', 'FretFlow/web/board.js', 'FretFlow/web/assets/piano/60.mp3', 'FretFlow/web/assets/violin/69.mp3',
    'FretFlow/web/drums.js', 'FretFlow/web/kit.js', 'FretFlow/web/paw.js', 'FretFlow/licenses/Big-Rusty-Drums.txt',
    *[f'FretFlow/web/assets/drums/{k}{v}.mp3' for k in (36,38,41,42,46,48,49,51) for v in ('','-m')],
    'FretFlow/licenses/VSCO2-piano-violin.txt', 'FretFlow/release.json',
    'FretFlow/engine/analyze.py', 'FretFlow/models/guitar.onnx', 'FretFlow/models/notes.onnx',
    'FretFlow/runtime/python.exe', 'FretFlow/runtime/msvcp140.dll', 'FretFlow/runtime/msvcp140_1.dll',
    'FretFlow/bin/ffmpeg.exe', 'FretFlow/WebView2/msedgewebview2.exe',
    'FretFlow/WebView2/msedge.dll', 'FretFlow/WebView2Loader.dll',
    'FretFlow/Microsoft.Web.WebView2.Core.dll', 'FretFlow/Microsoft.Web.WebView2.WinForms.dll',
]

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def inventory(root):
    folder = root / FOLDER
    if folder.is_symlink() or getattr(folder.stat(), 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError('The portable directory must be a real directory')
    expected = {'启动弦境.exe', '使用说明.txt', '练习素材', 'FretFlow'}
    actual = {f.name for f in folder.iterdir()}
    if expected != actual:
        raise ValueError(f'Unexpected portable layout: {expected ^ actual}')
    for rel in REQUIRED:
        f = folder / rel
        if not f.is_file() or not f.stat().st_size:
            raise FileNotFoundError(f)
    samples = folder / '练习素材'
    if len(list(samples.glob('*.mp3'))) != 4 or len(list(samples.glob('打印谱/*.pdf'))) != 4:
        raise ValueError('Incomplete practice collection')
    names, empty, files = set(), [], {}
    for f in sorted(folder.rglob('*')):
        name = f.relative_to(root).as_posix()
        if f.is_symlink() or getattr(f.stat(), 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError(f'Linked content in distribution: {name}')
        if name.casefold() in names or f.name.casefold() in {
            'studioqa.exe', 'fretflow.exe', '__pycache__', 'desktop.ini', 'thumbs.db',
            'webview', 'library', 'archived', 'microphone.allowed', '.git'
        } or f.suffix.lower() in ('.pyc','.pdb','.log','.flag','.tmp','.fretflow'):
            raise ValueError(f'Non-release file: {name}')
        names.add(name.casefold())
        if f.is_file():
            files[name] = sha(f)
        elif not any(f.iterdir()):
            empty.append(name + '/')
    return files, empty

def is_core(rel):
    rel = rel.split('/', 1)[1]
    return rel.startswith(CORE) or (rel.startswith('FretFlow/') and rel.count('/') == 1 and rel.endswith('.dll'))

def release_info():
    """Write FretFlow/release.json: the version and a digest of the core files."""
    target = ROOT / FOLDER / 'FretFlow' / 'release.json'
    if not target.is_file():
        target.write_text('{}\n', encoding='utf8')
    files, _ = inventory(ROOT)
    core = sorted((name.split('/', 1)[1], h) for name, h in files.items() if is_core(name))
    digest = hashlib.sha256('\n'.join(f'{n}:{h}' for n, h in core).encode('utf8')).hexdigest()
    (ROOT / FOLDER / 'FretFlow' / 'release.json').write_text(json.dumps({'version': VERSION, 'core': digest}, indent=2) + '\n', encoding='utf8')
    return digest

def updates(files, digest):
    """FretFlow-update.zip holds every non-core file; the JSON lists their hashes."""
    UPDATES.mkdir(parents=True, exist_ok=True)
    pack = UPDATES / 'FretFlow-update.zip'
    small = {name.split('/', 1)[1]: h for name, h in files.items() if not is_core(name)}
    with zipfile.ZipFile(pack, 'w', zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=False) as z:
        for rel in sorted(small):
            z.write(ROOT / FOLDER / rel, rel)
    with zipfile.ZipFile(pack) as z:
        for rel, h in small.items():
            with z.open(rel) as stream:
                if hashlib.file_digest(stream, 'sha256').hexdigest() != h:
                    raise ValueError('Update package checksum mismatch: ' + rel)
    notes = NOTES.read_text('utf8').strip() if NOTES.is_file() else ''
    manifest = dict(version=VERSION, core=digest, notes=notes, files=small,
                    package=dict(name=pack.name, size=pack.stat().st_size, sha256=sha(pack)))
    (UPDATES / 'FretFlow-update.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    return manifest

def build():
    digest = release_info()
    files, empty = inventory(ROOT)
    size = sum((ROOT / name).stat().st_size for name in files)
    work = Path(os.environ.get('FRETFLOW_WORK','D:/ai_work_space/fretflow_work')).resolve()
    work.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(prefix='fretflow-pack-',dir=work) as temporary:
        target = Path(temporary) / ARCHIVE.name
        with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=False) as z:
            z.write(ROOT / FOLDER, FOLDER + '/')
            for name in empty:
                z.write(ROOT / name, name)
            for name in sorted(files,key=lambda name:(name.count('/'),name)):
                z.write(ROOT / name, name)
        with zipfile.ZipFile(target, 'r') as z:
            if sorted(z.namelist()) != sorted([FOLDER+'/'] + empty + list(files)):
                raise ValueError('ZIP inventory mismatch')
            for entry in z.infolist():
                if not entry.flag_bits & 0x800:
                    raise ValueError('ZIP filename encoding mismatch: '+entry.filename)
                if entry.is_dir():
                    continue
                with z.open(entry) as stream:
                    if hashlib.file_digest(stream,'sha256').hexdigest() != files[entry.filename]:
                        raise ValueError('ZIP checksum mismatch: '+entry.filename)
        data = dict(archive=ARCHIVE.name, archiveBytes=target.stat().st_size, sha256=sha(target),
                    folder=FOLDER, unpackedBytes=size, fileCount=len(files), emptyFolders=empty, files=files)
        # Publish only a complete, verified archive. Use the same local drive as the output.
        ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
        target.replace(ARCHIVE)
    update = updates(files, digest)
    data['update'] = dict(files=len(update['files']), bytes=update['package']['size'], sha256=update['package']['sha256'])
    MANIFEST.parent.mkdir(exist_ok=True)
    MANIFEST.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n',encoding='utf8')
    print(json.dumps({k:v for k,v in data.items() if k!='files'},ensure_ascii=False, indent=2))

def verify(directory):
    data = json.loads(MANIFEST.read_text('utf8'))
    if sha(ARCHIVE) != data['sha256']:
        raise ValueError('Release archive hash differs from manifest')
    files, empty = inventory(directory.resolve())
    if files != data['files'] or empty != data['emptyFolders']:
        diff = [name for name in files.keys() | data['files'].keys() if files.get(name) != data['files'].get(name)]
        raise ValueError('Extracted copy differs from package: '+str(diff[:10]))
    print(f'Verified ZIP and {len(files)} extracted files by SHA-256, including all runtime and practice assets.')

if __name__ == '__main__':
    args = ArgumentParser(description=__doc__)
    args.add_argument('--verify',type=Path,help='Directory containing the extracted 弦境便携版 folder')
    selected = args.parse_args()
    if selected.verify:
        verify(selected.verify)
    else:
        build()
