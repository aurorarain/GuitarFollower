"""Capture only the frames used by the edit. Requires an isolated QA package."""
import json,os,sys,uuid,shutil
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'test'))
import run as qa
WORK=qa.WORK
FPS=30
BAR=240/122.5
CUTS=[
    (0,2,'drums'),(2,4,'guitar'),(4,6,'ukulele'),(6,7.875,'piano'),
    (7.875,12,'violin'),(12,13.5,'drums violin'),(13.5,15,'guitar violin'),
    (15,16,'drums'),(16,18,'drums guitar'),(18,20,'piano ukulele'),
    (20,22,'violin drums'),(22,24,'guitar ukulele'),(24,26,'piano violin'),
    (26,28,'drums violin guitar'),(28,32,'drums guitar ukulele piano violin')]
def f(b):
    return round(b*BAR*FPS)
def capture(id,still=False):
    dest=WORK/('stills' if still else 'shots')/id
    dest.mkdir(exist_ok=True,parents=True)
    body=(HERE/'take.js').read_text('utf8').replace('@@ID@@',json.dumps(id))
    requested=set()
    for a,b,instruments in CUTS:
        if id in instruments.split():requested.update(range(max(0,f(a)-5),min(f(32),f(b)+5)))
    todo=[v for v in sorted(requested) if not (dest/f'f{v:05}.jpg').exists()]
    if still:todo=[min(requested)+10,f(29)+6]
    for start in range(0,len(todo),510):
        frames=todo[start:start+510]
        folder=WORK/'shoot'/(id+'-'+uuid.uuid4().hex[:10])
        folder.mkdir(exist_ok=False,parents=True)
        for flag in ['record','offline']:(folder/(flag+'.flag')).touch()
        print(id,frames[0],frames[-1],len(frames),flush=True)
        result=qa.launch(folder,body.replace('@@FRAMES@@',json.dumps(frames)),1080,1920,True)
        assert result[0]['id']==id and result[-1]['count']==len(frames),result[-1]
        score=json.loads((WORK/'score/parts.json').read_text('utf8'))[id]['doc']['score']
        assert result[0].pop('score')==score,'App events differ from score'
        (dest/'geometry.json').write_text(json.dumps(result[0]),'utf8')
        print(result[-1],flush=True)
        for k in frames:
            file=f'f{k:05}.jpg'
            assert (folder/file).stat().st_size>30000,file
            (folder/file).replace(dest/file)
        shutil.rmtree(folder,ignore_errors=True)
if __name__=='__main__':
    if not os.environ.get('FRETFLOW_PORTABLE'):raise SystemExit('Set FRETFLOW_PORTABLE to a QA copy')
    if not qa.EXE.exists():qa.compile_tests()
    for id in (sys.argv[1] if len(sys.argv)>1 else 'drums,guitar,ukulele,piano,violin').split(','):
        capture(id,'--still' in sys.argv)
