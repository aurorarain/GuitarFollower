"""Package the revision separately. Never supply this to the WAV import."""
from pathlib import Path
import sys,zipfile
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from arrange import BAR,OPEN,build,verify
import numpy as np,soundfile as sf
def make():
    arr=build();verify(arr)
    src=P/'journey'/'流行的云.fretflow'
    with zipfile.ZipFile(src) as z:raw=json.loads(z.read('score.json').decode('utf-8-sig'))
    assert raw['title']=='流行的云' and raw['duration']==arr['duration'] and raw['key']=='D'
    # The audio and the actual import's timebase and waveform are retained.
    # Use performance data for the revised choice of strings, attacks and harmonies.
    d=raw.copy()
    d.update(title='流行的云',practiceMode='finger',version=1,offset=0,meter=4,capo=0,
             stem=False,builtin=False,arrangement='D 调指弹编配 · 岸部真明 作曲',writtenCapo=0,
             chords=arr['chords'],segments=arr['segments'],score=[],melody=[],notes=[],tracks={},
             pins=[dict(a=round(a*BAR,4),b=round(b*BAR,4),name=n) for a,b,n in [
               (0,2,'开头两小节'),(14,15,'第 15 小节 · 击弦与勾弦'),
               (18,20,'第 19–20 小节 · 高把位换弦'),(32,33,'第 33 小节 · 装饰音'),
               (62,64,'第 63–64 小节 · 高音回落'),(72,75,'尾声 · 保持余音')]])
    for e in arr['events']:
        notes=[];lead=[]
        for n in e['notes']:
            value={k:n[k] for k in ('s','f','finger','d')};value['c']=1
            notes.append(value)
            if n['role']=='melody':lead.append(value)
            d['notes'].append([e['t'],n['midi'],1,n['d']])
        d['score'].append(dict(t=e['t'],notes=notes,tech=e['tech']))
        if lead:d['melody'].append(dict(t=e['t'],notes=[lead[-1]],tech='' if e['tech']=='↓' else e['tech']))
    d['tracks']={'finger':d['score'],'lead':d['melody']}
    assert all(len(x['notes'])==1 for x in d['melody'])
    save(P/'clean.json',d)
    with zipfile.ZipFile(P/'ready.fretflow','w') as z:
        z.writestr('score.json',json.dumps(d,ensure_ascii=False,separators=(',',':')).encode('utf8'),compress_type=zipfile.ZIP_DEFLATED,compresslevel=7)
        z.write(P/'input'/'流行的云.mp3','original.mp3',compress_type=zipfile.ZIP_STORED)
    print('packed',len(d['notes']),len(d['score']),len(d['melody']),len(d['chords']),len(d['segments']))
    # One-to-one matches by MIDI and attack, never a per-track accuracy claim.
    target=read(P/'plucks.json');pairs=[];tied=set()
    for n in target:
        close=[(abs(t-n[1]),i) for i,(t,m,c,dt) in enumerate(raw['notes']) if m==n[4] and i not in tied and abs(t-n[1])<=.09]
        if close:
            a,i=min(close);tied.add(i);pairs.append(a)
    print('raw speaker test',len(raw['notes']),len(target),len(pairs))
    save(P/'comparison.json',dict(seconds=raw['duration'],tolerance_ms=90,direct_detected_notes=len(raw['notes']),raw_events=len(raw['tracks']['finger']),raw_segments=len(raw['segments']),arranged_notes=len(target),matched_one_to_one=len(pairs),unmatched_estimates=len(raw['notes'])-len(pairs),unmatched_performance=len(target)-len(pairs),median_abs_error_ms=round(float(np.median(pairs)*1000),2)))
if __name__=='__main__':make()
