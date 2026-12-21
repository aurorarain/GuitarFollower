from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
def shoot(out,src,wav):
    d=P/out
    if (d/'result.json').is_file():raise FileExistsError('Choose a fresh directory for a new take')
    body=(HERE/src).read_text('utf8')
    res=desktop(d,body,wav)
    r=res[-1]
    print('TAKE',out,r['initial'],len(r['ticks']),flush=True)
    assert r['header']['scale']==1.375
    return r
if __name__=='__main__':
    shoot(sys.argv[1] if len(sys.argv)>1 else 'journey','take.js',P/'input'/'流行的云.wav')
