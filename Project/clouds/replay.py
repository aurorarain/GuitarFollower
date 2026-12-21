from pathlib import Path
import sys,time
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
def replay():
    frames=7500;chunk=600
    shots=P/'playback'
    shots.mkdir(parents=True,exist_ok=True)
    for k in range(0,frames,chunk):
        stop=min(frames,k+chunk);out=shots/f'c{k:04}'
        if (out/'result.json').is_file() and len(list(out.glob('f????.png')))==stop-k:
            last=read(out/'result.json')[-1]
            if isinstance(last,dict) and len(last['ticks'])==stop-k:continue
        body=(HERE/'replay.js').read_text('utf8').replace('@@BEGIN@@',str(k)).replace('@@END@@',str(stop))
        print('starting',k,stop,flush=True)
        vals=desktop(out,body,P/'ready.fretflow')
        last=vals[-1]
        assert last['header']['scale']==1.375 and len(last['ticks'])==stop-k
        assert len(list(out.glob('f????.png')))==stop-k
        print('finished',k,stop,round(last['ms']/1000,1),'seconds',flush=True)
if __name__=='__main__':
    replay()
