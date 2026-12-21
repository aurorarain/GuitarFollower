"""Rebuild the film sound from the project scores and actual take timecodes.
Uses the very same FluidR3 string samples as the Windows app.
"""
import math, os, json, subprocess, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import maximum_filter1d, uniform_filter1d
import soundfile as sf
from music import TMP, PRACTICE, WEB, FF, RATE, sample, play, warm, finish, save_audio
N=90*RATE
rng=np.random.default_rng(19026)
def frame(t):return int(round(t*RATE))
def db(x):return 10**(x/20.)
def wave(name):
    x,rate=sf.read(TMP/name,dtype='float32',always_2d=True)
    assert rate==RATE and x.shape[1]==2
    return x
def phrases():
    js="""import {demo} from './demo.js';import {createTrack} from './music.js';
    const d=demo(3);
    console.log(JSON.stringify(['strum','finger','lead'].map(mode=>({title:d.title,duration:d.duration,capo:d.capo,bpm:d.bpm,score:createTrack(d,mode)}))))"""
    docs=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=WEB).decode('utf8'))
    values=[]
    for i,d in enumerate(docs):
        y=warm(play(d,pad=.72),.135 if i==0 else .18)
        values.append(y)
        filename=d['title']+' · 副歌'+['弹唱','指弹','单音'][i]+'练习版'
        if i==1:
            save_audio(TMP/'practice_ab.wav',y)
            subprocess.run([FF,'-nostdin','-y','-loglevel','error','-i',TMP/'practice_ab.wav','-c:a','libmp3lame','-b:a','256k',
                            '-metadata','title='+filename,'-metadata','artist=弦境 · 木吉他示范','-metadata','comment=64 BPM / G 指法 / 夹 1 品 / 自编练习段',
                            PRACTICE/('04 '+filename+'.mp3')],check=True)
    return values
def stretch(y,speed):
    cmd=[FF,'-hide_banner','-loglevel','error','-f','f32le','-ar',str(RATE),'-ac','2','-i','pipe:0',
         '-af','atempo='+str(speed),'-f','f32le','-ar',str(RATE),'-ac','2','pipe:1']
    b=subprocess.run(cmd,input=np.ascontiguousarray(y,dtype='<f4').tobytes(),stdout=subprocess.PIPE,check=True).stdout
    return np.frombuffer(b,dtype='<f4').reshape((-1,2))
def rms(y):return float(np.sqrt(np.mean(y*y)+1e-19))
def atlevel(y,level):return y*(db(level)/rms(y))
def combine():
    take=TMP.parent/os.environ.get('FRETFLOW_TAKE','take03')/'result.json'
    log=json.loads(take.read_text('utf8'))[-1]
    assert log['f']==1350
    y=np.zeros((N,2),'f')
    def place(t,x,gain=1,pan=0):
        a=frame(t);b=min(N,a+len(x))
        if x.ndim==1:x=x[:,None]
        y[a:b]+=x[:b-a]*np.array([1-pan,1+pan])*gain
    def clip(t,x,length,offset=0,level=-18,attack=.003,release=.099):
        a=frame(offset);b=frame(offset+length)
        u=x[a:b]
        place(t,finish(atlevel(u,level),attack,release))
    music=wave('music.wav')
    source=wave('film_source.wav')
    strum,finger,lead=phrases()
    # Do not superpose the G major instrumental and the A flat study.
    clip(0,music,36.21,0,-18.25,.003,1.03)
    clip(36+17/30,strum,3.79,0,-17.05,.002,.117)
    clip(36+225/30,finger,4.34,0,-16.94,.002,.122)
    clip(36+525/30,source,5.01,0,-17.25,.003,.12)
    frameNo,position=log['beats'][0]
    clip(36+frameNo/30,source,1.30,position-.125,-17.45,.009,.112)
    # Loop resets on a video frame. Change to the next rate only on wrap.
    section=source[frame(18):frame(21.08)]
    clip(36+881/30,stretch(section,.65),139/30,0,-17.55,.01,.043)
    clip(36+1020/30,stretch(section,.7),.31,0,-17.6,.005,.091)
    # The practice detector was driven with one wrong note and five matches.
    for j,(k,pitch,pos,wrong) in enumerate(log['listening']):
        s=sample(pitch,'steel')[:frame(.58 if wrong else .46)]
        s=np.stack([s*.98,s*1.02],axis=1)
        clip(36+k/30,s,len(s)/RATE,0,-19.4,.002,.115)
    clip(77.30,music,12.70,77.30,-18.25,2.36,.86)
    # A resonant, distant layer made from the local lesson, gated around demonstrations.
    for dest,duration,sourceStart,src,level in [(39.83,4.27,.23,strum,-31),(46.97,6.86,12.0,source,-28.8),
                                            (58.13,7.47,1.5,source,-30.5),(69.66,5.02,.18,finger,-32.1)]:
        pos=np.arange(frame(duration))/RATE
        x=src[frame(sourceStart):frame(sourceStart)+len(pos)]
        x=sosfilt(butter(2,1150,fs=RATE,btype='lowpass',output='sos'),x,axis=0)
        q=np.arange(frame(1.8))/RATE
        ir=rng.normal(size=len(q))*np.exp(-2.92*q)
        ir/=np.linalg.norm(ir)
        x=np.stack([fftconvolve(x[:,j],ir)[:len(x)] for j in range(2)],axis=1)
        if dest==58.13:x*=np.interp(pos,[0,1.32,1.55,2.95,3.28,duration],[1,1,.06,.06,1,1])[:,None]
        place(dest,finish(atlevel(x,level),.64,.88))
    # Timber resonances, felted taps and short air transitions.
    def tap(at,level,freq,pan=.0,span=.079):
        t=np.arange(frame(span))/RATE
        body=np.sin(2*np.pi*freq*t)+.43*np.sin(2*np.pi*freq*1.905*t)+.32*np.sin(2*np.pi*freq*.46*t)
        noise=sosfilt(butter(2,[301,5100],fs=RATE,btype='bandpass',output='sos'),rng.standard_normal(len(t)))
        v=(body*.58+noise*.86)*np.exp(-t*(7/span))*(1-np.exp(-t*3700))
        place(at,v*db(level),pan)
    for k,x,z,style,button in log['points']:
        if style=='click' or style=='focus':
            tap(36+k/30,-28.6 if button!='!play' else -26.8,rng.uniform(585,810),.37*(x-.5),.062)
    for t in (9.65,10.24,11.52,12.35,13.02,13.47,15.98,16.58,19.29,20.61,21.84,22.25,24.26,27.63,28.34,31.69,33.39,84.42,85.31):
        tap(t,-28.8,rng.uniform(162,312),rng.uniform(-.3,.3),.18)
    for t,n,span in [(17.54,23,1.73),(22.81,17,1.73),(25.17,6,1.39),(27.22,6,1.08),(82.72,18,1.52)]:
        for k in range(n):
            tap(t+span*(k/n)**1.13,-36+3*math.sin(k),370+30*k,.39*(2*k/n-1),.046)
    for at,duration,level in [(2.66,.56,-39),(8.06,.84,-38),(10.58,.75,-40),(16.47,.7,-40),(20.01,.75,-40),(28.58,.74,-39),
                             (29.49,3.14,-40),(35.41,.91,-39),(48.02,.58,-41),(52.04,.81,-42),(62.33,.43,-43),(70.30,.71,-42),(80.25,1.14,-39),(83.25,1.78,-41)]:
        count=frame(duration)
        x=sosfilt(butter(2,[166,1579],fs=RATE,btype='bandpass',output='sos'),rng.normal(size=(count,2)),axis=0)
        p=np.linspace(0.,1.,count)
        x*=np.sin(np.pi*p[:,None])**2*np.stack([1.32-p*.62,.7+p*.62],axis=1)
        place(at,atlevel(x,level))
    # Linked channels, 4 ms look-ahead with a gently smoothed gain envelope.
    y=sosfilt(butter(2,46,fs=RATE,btype='highpass',output='sos'),y,axis=0).astype('f')
    gain=1.17
    y*=gain
    amp=maximum_filter1d(np.max(abs(y),axis=1),size=frame(.042))
    limits=np.minimum(1.,db(-1.6)/(amp+1e-6))
    y*=uniform_filter1d(limits,size=frame(.014))[:,None]
    assert len(y)==N and np.all(np.isfinite(y))
    save_audio(TMP/'master.wav',finish(y,.003,.30))
    print('peak',round(20*np.log10(abs(y).max()),2),'dBFS')
    print('5 s RMS',np.round([20*np.log10(rms(y[i:i+5*RATE])) for i in range(0,N,5*RATE)],1))
if __name__=='__main__':combine()
