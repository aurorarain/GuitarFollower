"""Render with isolated CC0 steel-string plucks. No stems, vocals, percussion or extra instruments."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from arrange import build,verify,STEP,BAR,RATE,OPEN
from functools import lru_cache
from collections import Counter
import numpy as np
import soundfile as sf
from scipy import signal,ndimage
import hashlib,re
STRINGS=['','HighE','B','G','D','A','LowE']
NOTE='C Cs D Ds E F Fs G Gs A As B'.split()
NATIVE=P/'input'/'流行的云.wav'
def db(x):return 20*np.log10(np.maximum(1.e-8,np.abs(x)))
def gain(d):return 10**(d/20)
def cut(x,hz,which='highpass',order=2):
    return signal.sosfilt(signal.butter(order,hz,btype=which,fs=RATE,output='sos'),x,axis=0).astype('f4')
def meter(f):
    first=sp.run([str(FF),'-nostdin','-hide_banner','-i',str(f),'-vn','-af','loudnorm=I=-15:LRA=9:TP=-1.8:print_format=json','-f','null','-'],stderr=sp.PIPE,check=True)
    stat=first.stderr.decode('utf8','ignore');info=json.JSONDecoder().raw_decode(stat[stat.rfind('{'):])[0]
    return {k:float(info['input_'+k]) for k in ['i','tp','lra','thresh']}
sources={}
@lru_cache(None)
def sample(s,f,v):
    pitch=OPEN[s]+f
    name=NOTE[pitch%12]+str(pitch//12-1)
    path=SRC/'raw'/f'INSGuitarSteel_String{STRINGS[s]}_Vel0{v}_{name}_01.wav'
    assert path.is_file(),path
    a,rate=sf.read(path,frames=RATE*4,dtype='float32')
    assert rate==RATE and a.ndim==2 and a.shape[1]==2
    y=a.mean(1)
    attack=np.argmax(np.abs(y)>np.max(np.abs(y[:RATE//5]))*.103)
    pre=min(attack,round(.012*RATE))
    a=a[attack-pre:].copy(); y=y[attack-pre:]
    fade=min(int(.0038*RATE),max(1,pre//2))
    a[:fade]*=(np.sin(np.linspace(0,np.pi/2,fade))**2)[:,None]
    # Track the fundamental with sub-bin interpolation, correcting just the
    # stable deviation so attacks and natural pitch excursions remain live.
    expected=440*2**((pitch-69)/12)
    z=y[pre+1600:pre+31500];spct=np.abs(np.fft.rfft(z*np.hanning(len(z)),192000))
    lo=int(expected*3.9);hi=int(expected*4.1);pos=lo+spct[lo:hi].argmax()
    h,j,k=spct[pos-1:pos+2]
    freq=(pos+.5*(h-k)/(h-2*j+k))/4
    deviation=1200*np.log2(freq/expected)
    assert abs(deviation)<22,(path,deviation)
    section=y[pre+400:pre+13000]
    amp=np.sqrt(.73*np.mean(section**2)+.27*np.mean(y[pre+6800:pre+21900]**2))
    # Gentle compensation of the microphone/body response, and short transient control.
    level=amp**.83*(np.percentile(abs(y[:19000]),99.97)/3.8)**.17
    sources[path.name]={'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'attack_ms':round(1000*attack/RATE,2),'cents':round(float(deviation),2)}
    return a,pre,level,deviation,path.name

def room(x):
    # Guitar reflected from timber walls. All energy derives from the dry take.
    rng=np.random.default_rng(746081)
    mono=x.mean(1).copy()
    out=x.copy()
    for i,taps in enumerate([[(.013,.091),(.025,.055),(.034,-.042),(.043,.034),(.065,.025)],[(.016,.085),(.021,-.052),(.036,.049),(.052,.031),(.059,-.019)]]):
        ir=np.zeros(int(1.37*RATE),np.float32)
        for d,vol in taps:ir[round(d*RATE)]+=vol
        t=np.arange(len(ir))/RATE
        tail=rng.normal(0,1,len(t))*np.minimum(1,np.maximum(0,(t-.021)/.041))*np.exp(-t*5.1)
        tail=cut(cut(tail,245),5300,'lowpass')
        tail=tail*(.182/np.linalg.norm(tail))
        ir=cut(cut(ir,138),7600,'lowpass')+tail
        out[:,i]+=signal.oaconvolve(mono,ir,mode='full')[:len(x)]
    return out

def mix(song):
    rng=np.random.default_rng(18249)
    target=round(song['duration']*RATE)
    dry=np.zeros((target,2),np.float32)
    log=[];used=Counter()
    for i,e in enumerate(song['events']):
        t=e['t'];bar=e['bar'];step=e['step']
        delay=.012+.0071*np.sin(.71*t)+.0033*np.sin(4.3*t)
        delay+=rng.uniform(-.0053,.0053)+(.005 if step%2 else 0)
        if bar in (7,15,23,31,39,47,55,63,71) and step>=6:delay+=.010*(step-5)
        if bar>=73:delay+=.010*(step%4)+.004*(step//4)
        if bar==74:delay+=step*.023
        for j,n in enumerate(e['notes']):
            s,f=n['s'],n['f'];code=n['code'];m=n['midi'];role=n['role']
            amp=n['power']*(1.045,.934,1.04,.92,1.,.927,1.01,.91)[step]
            amp*=rng.uniform(.946,1.048)
            amp*=1+.047*np.sin(.14*t+.48)+.038*np.cos(.23*t)
            if role=='melody' and code in ('T','C'):amp*=1.045
            if role=='melody' and code in ('A','B','T','C'):amp*=.985
            if n['tech']:amp*=.78 if n['tech']=='H' else .67
            if bar==74 and step==2:amp=.95 if role=='melody' else .86
            if bar>=72 and e['step']>4:amp*=.93
            if (s,f)==(1,5):v=1 if rng.random()<.67 else 2
            elif role=='melody':v=2 if (amp+rng.uniform(-.05,.05)>.885) else 1
            else:v=1 if (rng.random()<.8) else 2
            if n['tech']:v=1
            if v==2 and amp>1.05 and code in ('D','G','T') and step in (0,2,6) and rng.random()<.36:v=3
            wav,pre,ref,detune,fn=sample(s,f,v)
            used[fn]+=1
            # Slight arpeggiation from thumb to treble. Chord roll only at cadence.
            begin=t+delay+j*(.0205 if e['tech']=='↓' else .0092)+rng.uniform(-.0019,.0019)
            at=int(round(begin*RATE))-pre
            length=n['d']+(.005 if n['tech'] else .008)
            if role=='inner' and bar<74:length*=rng.uniform(.84,.98)
            duration=int(round(length*RATE))+pre
            cents=rng.normal(0,.84)-detune*.92
            factor=2**(cents/1200)
            duration=min(duration,int((len(wav)-3)/factor),len(dry)-at)
            q=np.arange(duration)*factor
            g=q.astype('int32');r=(q-g).astype('f4')[:,None]
            x=wav[g]+r*(wav[g+1]-wav[g])
            if n['tech']:
                x=cut(x,5000,'lowpass');hsoft=min(len(x),pre+round(.009*RATE))
                x[:hsoft]*=np.linspace(.38,1,hsoft)[:,None]
            # Dampen the tail by fret pressure; the last four voices ring freely.
            release=min(int(.30*duration),round(RATE*(.064 if s<4 else .083)))
            if bar==74 and step==2:release=int(.68*RATE)
            env=np.ones(duration,dtype='f4')
            env[-release:]=np.cos(np.linspace(0,np.pi/2,release))**2
            env*=np.exp(-np.maximum(0,np.arange(duration)/RATE-.185)*(.19 if role=='melody' else .32))
            vol={'melody':.071,'bass':.061,'inner':.041}[role]
            if m>=69:vol*=.91
            if m in (50,52,54):vol*=.975
            if s==2 and f==3:vol*=.975
            if role=='bass' and len(e['notes'])>1:vol*=.93
            if bar==74 and step==2:vol*=.91
            x*=((vol*amp/ref)*env)[:,None]
            pan=(3.4-s)*.032+.011*math.sin(.77*t)
            x*=np.array([1.-pan,1.+pan],'f4')
            sub=max(0,-at);dry[at+sub:at+duration]+=x[sub:]
            log.append([round(t,6),round(float(begin),6),s,f,m,role,fn])
    # Broad room and presence EQ. No generated noise, pads or metronome.
    dry=cut(dry,62,'highpass',2)
    dry=dry+.067*cut(dry,3400)-.064*cut(cut(dry,172),395,'lowpass')
    wet=room(dry)
    wet*=.906
    wet[-round(.55*RATE):]*=np.cos(np.linspace(0,np.pi/2,round(.55*RATE)))[:,None]**2
    wet[:96]*=np.linspace(0,1,96)[:,None]
    print('mix',len(log),'string attacks,',len(used),'distinct sample files',flush=True)
    save(P/'plucks.json',log);save(P/'sample_sources.json',sources)
    return wet
def master(x,dest,goal=-15.25):
    dest.parent.mkdir(exist_ok=True,parents=True)
    temp=P/'meter-temp.wav'
    sf.write(temp,x,RATE,subtype='FLOAT')
    initial=meter(temp)
    x=x*gain(goal-initial['i'])
    peak0=np.max(np.abs(x))
    # One stereo-linked detector, 4 ms lookahead. No auto makeup.
    env=np.max(abs(x),axis=1)
    peak=ndimage.maximum_filter1d(env,385)
    take=np.minimum(1.,gain(-2.05)/np.maximum(peak,.00001))
    take=ndimage.minimum_filter1d(take,501)
    comp=ndimage.uniform_filter1d(take,307)
    x*=comp[:,None]
    print('limiting:',round(float(db(peak0)),2),'dBFS pre-ceiling,',round(float(100*np.mean(comp<.999)),3),'% affected',flush=True)
    sf.write(dest,x,RATE,subtype='PCM_24')
    final=meter(dest);print('master',final,flush=True)
    return {'raw':initial,'master':final,'length':len(x)/RATE,'mono_correlation':round(float(np.corrcoef(x[::5].T)[0,1]),4),'peak_limiting_percent':round(float(100*np.mean(comp<.999)),4)}
if __name__=='__main__':
    score=build();verify(score);save(P/'performance.json',score)
    vals=master(mix(score),NATIVE)
    save(P/'master.json',vals)
    ff('-i',NATIVE,'-map_metadata','-1','-c:a','libmp3lame','-b:a','320k','-write_xing','1',NATIVE.with_suffix('.mp3'))
    print('source ready',NATIVE,flush=True)
