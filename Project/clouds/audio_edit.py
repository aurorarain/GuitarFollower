"""30 fps EDL. Only guitar, no voice-over, drum, pad, room bed or UI beeps."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
import soundfile as sf
import numpy as np
from scipy.signal import correlate,correlation_lags
from sound import NATIVE,meter,RATE,gain
N=RATE//30
def cutmusic():
    raw,sr=sf.read(NATIVE,dtype='float32');assert sr==48000
    assert len(raw)==250*RATE and raw.shape[1]==2
    mix=np.zeros((1800*N,2),'f4')
    marks=[]
    def splice(a,b,at,level=0,fadein=.025,fadeout=.06,src=raw,speed=1,tag=''):
        m=int(round(at*RATE));l=(b-a)*N
        out=src[m:m+l].copy()*gain(level)
        if len(out)<l:out=np.pad(out,((0,l-len(out)),(0,0)))
        if fadein:
            x=round(fadein*RATE);out[:x]*=(np.sin(np.linspace(0,np.pi/2,x))**2)[:,None]
        if fadeout:
            x=round(fadeout*RATE);out[-x:]*=(np.cos(np.linspace(0,np.pi/2,x))**2)[:,None]
        mix[a*N:b*N]+=out
        marks.append(dict(first=a,stop=b,source_s=at,speed=speed,label=tag,delta_db=level,attack_ms=round(fadein*1000),release_ms=round(fadeout*1000)))
    splice(0,450,1600/30,-1.65,.009,.175,tag='山峰主题 · 操作配乐')
    splice(450,727,0,0,0,.18,tag='实机初稿跟弹与打开编辑器')
    t=read(P/'journey'/'result.json')[-1]['evidence'][0][0]
    splice(728,767,t-.125,.0,.019,.046,tag='原声核对 · 从编辑点前 125 ms 听 1.3 秒')
    splice(767,1070,239.9,-2.05,.083,.135,tag='拆段与调速')
    # Keep both channels phase-locked. Feed extra tail to the stretcher.
    for a,b,speed in [(1070,1337,.75),(1337,1587,.80)]:
        dest=P/f'tempo{int(speed*100)}.wav'
        ff('-t','8.5','-i',NATIVE,'-af',f'rubberband=tempo={speed}:pitch=1:transients=crisp:channels=together:pitchq=quality','-c:a','pcm_f32le',dest)
        y,r=sf.read(dest,dtype='float32');assert r==RATE
        ao=round((200*N)/speed)
        # Stop just before the next bar. A 1/90 s alignment gap remains for the first repeat.
        cut=min(ao,(b-a)*N)
        y=y[:cut].copy()
        splice(a,b,0,.35,.001,.043,src=y,speed=speed,tag='前两小节循环')
    splice(1587,1800,250-213/30,-.48,.115,0,tag='导出与最后的和弦')
    assert np.max(abs(mix))<1
    sf.write(P/'demo.wav',mix,RATE,subtype='PCM_24')
    with sf.SoundFile(P/'complete.wav','w',RATE,2,subtype='PCM_24') as f:
        f.write(mix);f.write(raw)
    short_info=meter(P/'demo.wav');print('demo',short_info,flush=True)
    result={'edits':marks,'short':short_info,'full':meter(P/'complete.wav'),'song':meter(NATIVE)}
    save(P/'soundtrack.json',result)
    print('full',result['full'],flush=True)
if __name__=='__main__':cutmusic()