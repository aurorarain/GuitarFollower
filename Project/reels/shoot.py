"""Capture each featured song frame by frame in the QA build of FretFlow.

Usage: shoot.py <instrument> [chunk]
Frames go to FRETFLOW_REEL_WORK/<instrument>/frames as f00000.jpg.
The QA window is sized in device pixels; record.flag sets WebView zoom 0.6875.
"""
import json, os, shutil, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'test'))
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\reels'))
os.environ['FRETFLOW_WORK'] = str(WORK)
import run as qa

# Practice mode filmed per instrument. Length comes from track.json, written by the first chunk.
SONGS = {'piano': 'finger', 'ukulele': 'finger', 'violin': 'lead'}
INTRO, OUTRO, FPS = 2.0, 2.0, 30
W, H = int(os.environ.get('REEL_W', 1080)), int(os.environ.get('REEL_H', 1920))

def frames_for(out):
    seconds = json.loads((out / 'track.json').read_text('utf8'))['doc']['duration']
    return round((INTRO + seconds + OUTRO) * FPS)

def shoot(inst, chunk=600, limit=None):
    mode = SONGS[inst]
    out = WORK / inst
    total = limit or 600
    frames = out / 'frames'
    frames.mkdir(parents=True, exist_ok=True)
    body = (HERE / 'take.js').read_text('utf8')
    begin = 0
    while begin < total:
        end = min(total, begin + chunk)
        if all((frames / f'f{k:05}.jpg').is_file() for k in range(begin, end)) and (out / 'track.json').is_file():
            begin = end
            if not limit:
                total = frames_for(out)
            continue
        folder = out / f'c{begin:05}'
        if folder.exists():
            shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        (folder / 'record.flag').touch()
        (folder / 'offline.flag').touch()
        js = (body.replace('@@STUDY@@', json.dumps(inst)).replace('@@MODE@@', json.dumps(mode))
              .replace('@@INTRO@@', str(INTRO)).replace('@@BEGIN@@', str(begin)).replace('@@END@@', str(end)))
        print('capture', inst, begin, end, flush=True)
        res = qa.launch(folder, js, W, H, True)
        info = [r for r in res if isinstance(r, dict)]
        if begin == 0:
            (out / 'track.json').write_text(json.dumps(info[0], ensure_ascii=False), 'utf8')
        print('  ms', info[-1]['ms'], flush=True)
        for k in range(begin, end):
            (folder / f'f{k:05}.jpg').replace(frames / f'f{k:05}.jpg')
        time.sleep(1.5)
        shutil.rmtree(folder, ignore_errors=True)
        begin = end
        if not limit:
            total = frames_for(out)
    return total

if __name__ == '__main__':
    qa.compile_tests()
    try:
        for inst in sys.argv[1].split(','):
            shoot(inst, limit=int(sys.argv[2]) if len(sys.argv) > 2 else None)
    finally:
        if qa.EXE.is_file():
            qa.EXE.unlink()
