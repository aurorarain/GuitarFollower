"""Capture the four layers of 弦境扒万物 #01 (frames named by song frame).

Usage: shoot.py [violin,ukulele,guitar,piano]
Work folder: FRETFLOW_REEL_WORK (default D:\\ai_work_space\\fretflow_work\\abstract\\01-ji).
"""
import json, os, shutil, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'test'))
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\abstract\01-ji'))
os.environ['FRETFLOW_WORK'] = str(WORK)
import run as qa

sys.path.insert(0, str(HERE))
import firstsong
FPS, BPM, BARS = 30, firstsong.BPM, firstsong.BARS
BAR = 240 / BPM
ENTRY = {'violin': 0, 'ukulele': 0, 'guitar': 0, 'piano': 0}
END = round((BARS * BAR + .8) * FPS)
W, H = 1080, 1920

def shoot(inst, chunk=600):
    out = WORK / inst
    frames = out / 'frames'
    frames.mkdir(parents=True, exist_ok=True)
    body = (HERE / 'take.js').read_text('utf8').replace('//@@SONG@@', (HERE / 'song.js').read_text('utf8'))
    first = round(ENTRY[inst] * BAR * FPS)
    last = min(END, first + int(os.environ.get('NEST_LIMIT', 10**6)))
    for begin in range(first, last, chunk):
        end = min(last, begin + chunk)
        if all((frames / f'f{k:05}.jpg').is_file() for k in range(begin, end)) and (out / 'track.json').is_file():
            continue
        folder = out / f'c{begin:05}'
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        (folder / 'record.flag').touch()
        (folder / 'offline.flag').touch()
        js = body.replace('@@INST@@', json.dumps(inst)).replace('@@BEGIN@@', str(begin)).replace('@@END@@', str(end))
        print('capture', inst, begin, end, flush=True)
        res = qa.launch(folder, js, W, H, True)
        info = [r for r in res if isinstance(r, dict)]
        if begin == first:
            (out / 'track.json').write_text(json.dumps(info[0], ensure_ascii=False), 'utf8')
            for still in folder.glob('still*.jpg'):
                still.replace(WORK / still.name)
        print('  ms', info[-1]['ms'], flush=True)
        for k in range(begin, end):
            (folder / f'f{k:05}.jpg').replace(frames / f'f{k:05}.jpg')
        time.sleep(1.5)
        shutil.rmtree(folder, ignore_errors=True)

if __name__ == '__main__':
    qa.compile_tests()
    try:
        for inst in (sys.argv[1] if len(sys.argv) > 1 else 'violin,ukulele,guitar,piano').split(','):
            shoot(inst)
    finally:
        if qa.EXE.is_file():
            qa.EXE.unlink()
