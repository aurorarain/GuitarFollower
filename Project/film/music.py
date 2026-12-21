"""Offline render of the three scores and the 90 s film master.
The three short études are written for this project. Sample credits in FretFlow/licenses.
"""
from pathlib import Path
import subprocess, json, math, os
from functools import lru_cache
import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.ndimage import map_coordinates
DIR=Path(__file__).resolve().parent
ROOT=DIR.parents[1]/'弦境便携版'
WEB=ROOT/'FretFlow'/'web'
ASSETS=WEB/'assets'
FF=ROOT/'FretFlow'/'bin'/'ffmpeg.exe'
TMP=Path(os.environ.get('FRETFLOW_WORK','D:/ai_work_space/fretflow_work'))/'production'
PRACTICE=ROOT/'练习素材'
RATE=48000
OPEN=[0,64,59,55,50,45,40]
def studies():
    run=subprocess.check_output(['node','--input-type=module','-e',
        "import {demo} from './demo.js';console.log(JSON.stringify([0,1,2].map(demo)))"],cwd=WEB)
    return json.loads(run.decode('utf8'))
@lru_cache(None)
def sample(p,tone):
    key=((p+1)//2)*2
    data,rate=sf.read(ASSETS/tone/f'{key}.mp3',dtype='float32')
    y=data.mean(1) if data.ndim>1 else data
    start=max(0,int(np.argmax(abs(y)>.006))-120)
    x=np.arange(0,len(y)-start-3,rate/RATE*2**((p-key)/12))
    audio=map_coordinates(y[start:],[x],order=3,mode='nearest')
    return audio/max(.007,np.percentile(np.abs(audio[:17000]),97))
def play(d,tone='steel',seconds=None,pad=0):
    rng=np.random.default_rng(623)
    dur=seconds or d['duration']
    track=d['score']
    frames=int((dur+pad)*RATE)
    dry=np.zeros((frames,2),dtype='float32')
    times={};events=[]
    for idx,e in reversed(list(enumerate(track))):
        start=e['t'];over=idx==len(track)-1
        if start>=dur:continue
        sweep=e.get('tech') in ('↓','↑')
        for j,n in enumerate(e['notes']):
            s=n['s']
            duration=min((times.get(s,dur)-start+.01),n['d']*1.18+.096)
            times[s]=start
            amt=.018 if sweep else .004
            t=start+max(0,j*amt+(rng.uniform(-.003,.003) if start>0 else .001))
            vel=(1.1 if s<3 else .89 if s<5 else 1.)*rng.uniform(.91,1.03)
            if e.get('tech') in ('H','P'):vel*=.73
            if len(e['notes'])>1:vel*=.82
            if over:vel*=.92
            elif (start*d['bpm']/60)%1>.1:vel*=.86
            events.append((t,s,n['f'],duration,vel,e.get('tech','')))
    for t,s,f,durNote,vel,tech in events[::-1]:
        a=int(t*RATE);pitch=OPEN[s]+f+d.get("capo",0)
        source=sample(pitch,tone)
        length=min(int((durNote+.038)*RATE),len(source),frames-a)
        if length<48: continue
        y=source[:length].copy()
        # Light finger-release damping, then an exponential tail.
        ramp=min(length//2,int(RATE*(.064 if durNote<.6 else .14)))
        y[-ramp:]*=np.hanning(2*ramp)[ramp:]
        if tech in ('P','H'):
            attack=min(int(RATE*.018),length)
            y[:attack]*=np.linspace(.24,1,attack)
        if f>=7:vel*=.95
        pan=(s-3.5)*.054+rng.uniform(-.038,.038)
        dry[a:a+length,0]+=y*vel*(1-pan)
        dry[a:a+length,1]+=y*vel*(1+pan)
    return dry
def warm(dry,wet=.145):
    rng=np.random.default_rng(738)
    mix=dry.copy()
    for s in range(2):
        t=np.arange(int(RATE*1.16))/RATE
        ir=rng.standard_normal(len(t))*np.exp(-t*6.9)
        ir[:int(RATE*.018)]=0
        ir=sosfilt(butter(2,[120,6800],fs=RATE,btype='bandpass',output='sos'),ir)
        ir/=np.linalg.norm(ir)
        ir[int(RATE*(.017+s*.004))]+=.22
        ir[int(RATE*(.057-s*.002))]+=.13
        mix[:,s]+=wet*fftconvolve((dry[:,s]*.58+dry[:,1-s]*.42),ir,mode='full')[:len(dry)]
    mix=sosfilt(butter(2,58,fs=RATE,btype='highpass',output='sos'),mix,axis=0)
    mix=np.tanh(mix/(np.percentile(np.abs(mix),99.91)+.00001)*.88)
    return (mix*.92/max(1.,abs(mix).max())).astype('float32')
def finish(y,startfade=.003,endfade=.20):
    y=y.copy()
    for k,s in [(1,startfade),(-1,endfade)]:
        m=round(RATE*s)
        y[::k][:m]*=(.5-.5*np.cos(np.linspace(0,math.pi,m)))[:,None]
    return y
def save_audio(where,y):
    sf.write(where,finish(y),RATE,subtype='PCM_24')
def export_audio():
    TMP.mkdir(exist_ok=True,parents=True);PRACTICE.mkdir(exist_ok=True,parents=True)
    demos=studies()
    for j,d in enumerate(demos):
        path=TMP/f'study{j}.json'
        path.write_text(json.dumps(d,ensure_ascii=False),encoding='utf8')
        tone=['steel','nylon','steel'][j]
        y=warm(play(d,tone))
        save_audio(TMP/f'study{j}.wav',y)
        subprocess.run([str(FF),'-y','-loglevel','error','-i',str(TMP/f'study{j}.wav'),'-c:a','libmp3lame','-b:a','256k','-metadata','title='+d['title'],'-metadata','artist=弦境 FretFlow',str(PRACTICE/(f'0{j+1} '+d['title']+'.mp3'))],check=True)
        print(d['title'],d['duration'],'seconds',len(d['score']),'gestures',round(20*np.log10(np.sqrt(np.mean(y*y))),2),'dB RMS')
    d=demos[0]
    # Eighteen seconds of the opening theme reprise in the film.
    full=play(d,pad=1.2);soft=play(d,'nylon',pad=1.2)
    music=np.zeros((90*RATE,2),np.float32)
    music[:18*RATE]=soft[:18*RATE]*.77
    music[18*RATE:]=full[:72*RATE]*.96
    music[:18*RATE]=finish(music[:18*RATE],.003,.115)
    # A second, soft upper voice enters in the close-up.
    middle=np.zeros_like(music)
    for start,end in [(18,36),(66,88)]:
        middle[int(start*RATE):int(end*RATE)]=finish(soft[(start-18)*RATE:(end-18)*RATE],.01,.38)
    music[586:]+=.23*middle[:-586,::-1]
    soundtrack=warm(music,.23)
    save_audio(TMP/'music.wav',finish(soundtrack,.003,.72))
    save_audio(TMP/'film_source.wav',warm(play(d,seconds=24),.132))
if __name__=='__main__':export_audio()
