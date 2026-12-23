"""Check the distributed files and cross-read the app's own exports."""
import sys,os,hashlib,struct,subprocess,json,zipfile,math
import xml.etree.ElementTree as ET
from pathlib import Path
T=Path(__file__).resolve().parent
ROOT=T.parents[1]
PORT=Path(os.environ.get('FRETFLOW_PORTABLE',ROOT/'弦境便携版')).resolve()
APP=PORT/'FretFlow'
FF=APP/'bin/ffmpeg.exe'
def sha(f):
    with f.open('rb') as handle:return hashlib.file_digest(handle,'sha256').hexdigest()
def verify_audio(path):
    subprocess.run([FF,'-v','error','-nostdin','-xerror','-threads','1','-filter_threads','1','-i',path,'-map','0:a:0','-threads','1','-f','null','-'],check=True,creationflags=0x8004000 if sys.platform=='win32' else 0)
def midi_count(blob,channel=None):
    assert blob[:4]==b'MThd' and blob[14:18]==b'MTrk'
    assert struct.unpack('>I',blob[18:22])[0]==len(blob)-22
    n=22;total=0;active=set();last=0
    def variable():
        nonlocal n
        r=0
        while True:
            v=blob[n];n+=1;r=r*128+(v&127)
            if not v&128:return r
    while n<len(blob):
        last+=variable()
        tag=blob[n];n+=1
        if tag==255:
            n+=1
            size=variable()
            n+=size
        elif tag>>4==12:n+=1
        elif tag>>4 in (8,9):
            if channel is not None:assert tag&15==channel-1
            note=(tag&15,blob[n]);vel=blob[n+1];n+=2
            if tag>>4==9 and vel>0:
                assert note not in active
                active.add(note);total+=1
            else:active.remove(note)
        else:raise AssertionError(('MIDI status byte',tag))
    assert not active and blob[-3:]==b'\xff\x2f\x00' and last>0
    return total
def verify_suite(suite):
    summary=json.loads((suite/'summary.json').read_text('utf8'))
    out={}
    for mode in ['strum','finger','lead','evening']:
        d=suite/('print-'+mode)
        info=summary[d.name][-1]
        take=lambda ext:next(p for p in d.glob('*.'+ext) if p.name!='pick.txt')
        count=midi_count(take('mid').read_bytes())
        score=ET.parse(take('musicxml'))
        assert score.getroot().tag=='score-partwise'
        notes=score.findall('.//note[pitch]')
        assert len(notes)==count==info['count']
        assert all(n.find('notations/technical/string') is not None and n.find('notations/technical/fret') is not None for n in notes)
        assert take('pdf').read_bytes().startswith(b'%PDF-')
        assert '品位' in take('txt').read_text('utf-8-sig')
        with zipfile.ZipFile(take('fretflow')) as z:
            assert z.testzip() is None
            doc=json.loads(z.read('score.json'))
            assert len(doc['tracks'][info['m']])==info['events']
        out[mode]=dict(pitches=count,events=info['events'],measures=len(score.findall('.//measure')))
    drums=suite/'drums'
    take=lambda ext:next(drums.glob('一爪定拍.'+ext))
    with zipfile.ZipFile(take('fretflow')) as z:
        assert z.testzip() is None
        doc=json.loads(z.read('score.json'))
    assert doc['instrument']=='drums' and doc['score']==doc['tracks']['kit']
    count=midi_count(take('mid').read_bytes(),10)
    score=ET.parse(take('musicxml'))
    hits=score.findall('.//note[unpitched]')
    assert len(hits)==count==len(doc['notes'])==summary['percussion']['counts']['drums']
    assert len(doc['score'])==summary['percussion']['events']
    assert {n.text for n in score.findall('.//midi-channel')}=={'10'}
    assert len(score.findall('.//measure'))==32 and not score.findall('.//pitch')
    assert len(score.findall('.//score-instrument'))==8
    assert take('pdf').read_bytes().startswith(b'%PDF-') and b'%%EOF' in take('pdf').read_bytes()[-128:]
    assert '鼓身' in take('txt').read_text('utf-8-sig')
    out['drums']=dict(hits=count,events=len(doc['score']),measures=32,midiChannel=10)
    for mode in ['flow','offline']:
        f=next((suite/mode).glob('*.fretflow'))
        with zipfile.ZipFile(f) as z:
            assert z.testzip() is None
            names=z.namelist()
            assert 'score.json' in names and 'original.mp3' in names
            if mode=='offline':assert 'guitar.mp3' in names and 'backing.mp3' in names
        out[mode]=names
    return out
def scan(suite):
    scores=verify_suite(suite)
    bad=[f.relative_to(ROOT).as_posix() for f in ROOT.rglob('*') if f.name in ('__pycache__','StudioQA.exe') or f.suffix in ('.pyc','.tmp','.log','.flag')]
    assert not bad,bad
    release=[PORT/'启动弦境.exe',APP/'WebView2/msedgewebview2.exe',APP/'runtime/msvcp140.dll',APP/'runtime/msvcp140_1.dll',APP/'models/notes.onnx',APP/'models/guitar.onnx',APP/'runtime/python.exe',FF,APP/'web/assets/midnight.glb',ROOT/'Project/model/midnight.sculta',PORT/'使用说明.txt']
    for f in release:
        assert f.is_file() and f.stat().st_size>1024
        if f.suffix=='.exe':
            with f.open('rb') as h:
                assert h.read(2)==b'MZ'
    src=PORT/'练习素材'
    for kind in ('steel','nylon'):
        folder=APP/'web/assets'/kind
        assert {p.stem for p in folder.glob('*.mp3')}==set(map(str,range(40,89,2)))
        for f in folder.glob('*.mp3'):verify_audio(f)
    kits=list((APP/'web/assets/drums').glob('*.mp3'))
    assert {f.stem for f in kits}=={str(n)+s for n in (36,38,41,42,46,48,49,51) for s in ('','-m')}
    for kind,expected in [('piano',36),('violin',14)]:
        files=list((APP/'web/assets'/kind).glob('*.mp3'))
        assert len(files)==expected
        kits.extend(files)
    for f in kits:verify_audio(f)
    full=[*src.glob('*.mp3'),*src.glob('*.mp4'),*ROOT.glob('Film/*.mp4')]
    assert len(full)==6
    for f in full:verify_audio(f)
    media=[*full,*src.glob('打印谱/*.pdf'),*ROOT.glob('Film/*.jpg')]
    assert len(media)==11
    model=APP/'web/assets/midnight.glb'
    with model.open('rb') as h:
        magic,version,size,n,chunk=struct.unpack('<4s4I',h.read(20))
        assert magic==b'glTF' and version==2 and size==model.stat().st_size
        glb=json.loads(h.read(n))
    names={n['name'] for n in glb['nodes']}
    assert len(names)==362 and names==set(json.loads((ROOT/'Project/model/parts.json').read_text('utf8')))
    tris=[sum(glb['accessors'][p['indices']]['count']//3 for p in m['primitives']) for m in glb['meshes']]
    counts=dict(nodes=len(names),uniqueMeshTriangles=sum(tris),instancedTriangles=sum(tris[v['mesh']] for v in glb['nodes'] if 'mesh' in v))
    print('Exports',scores,'Sculta',counts)
    def label(f):
        return ('弦境便携版/'+f.relative_to(PORT).as_posix()) if f.is_relative_to(PORT) else f.relative_to(ROOT).as_posix()
    hashes={label(f):sha(f) for f in sorted(media+release+kits+list((APP/'web').glob('*.js'))+[APP/'web/index.html',APP/'web/style.css',APP/'engine/analyze.py'])}
    print('Fingerprints',len(hashes))
    (suite/'release.json').write_text(json.dumps(dict(exports=scores,model=counts,sha256=hashes),ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':scan(Path(sys.argv[1]))
