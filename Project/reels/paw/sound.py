"""Render 五件合奏 from scores.mjs, using the same bank, velocities and chokes.
Usage: sound.py WORK WEB [raw|mix]   (the web directory contains assets/)
"""
from pathlib import Path
from functools import lru_cache
import json, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from scipy.ndimage import maximum_filter1d
import soundfile as sf

SR=44100
DB=lambda value: 10**(value/20)
PAN={'guitar':-.34,'ukulele':.39,'piano':-.08,'violin':.11,'drums':0}
DRUM_PAN={36:0,38:-.08,41:.33,42:-.39,46:-.39,48:-.25,49:-.45,51:.43}
def level(x):
    return round(10*np.log10(np.mean(x*x)+1e-12),2)

def shelf(x,hz,db):
    low=sosfilt(butter(2,hz,fs=SR,output='sos'),x,axis=0)
    return x+low*(DB(db)-1)

def eq(x,hz,q,gain):
    a=10**(gain/40);w=2*np.pi*hz/SR
    s=np.sin(w)/(2*q);c=-2*np.cos(w)
    return lfilter([1+s*a,c,1-s*a],[1+s/a,c,1-s/a],x,axis=0)

def hp(x,hz):
    return sosfilt(butter(2,hz,fs=SR,btype='highpass',output='sos'),x,axis=0)

def position(x,pan):
    return x[:,None]*np.sqrt([1-pan,1+pan])

@lru_cache(None)
def sample(file):
    a,sr=sf.read(file,always_2d=True,dtype='float64')
    assert sr==SR
    return a.mean(axis=1)

def room(x,decay,delay,seed):
    n=round(SR*decay)
    rng=np.random.default_rng(seed)
    f=rng.normal(0,1,n)*np.exp(-np.arange(n)*6/n)
    f[:round(SR*delay)]=0
    f=hp(sosfilt(butter(1,7800,fs=SR,output='sos'),f),310)
    f/=np.linalg.norm(f)
    return fftconvolve(x,f)[:len(x)]

def render(id,part,web):
    bank,tone=part['bank'],part['tone']
    doc=part['doc'];track=doc['score']
    total=round(doc['duration']*SR)
    out=np.zeros((total,2))
    voices=[]
    for e in track:
        tech=e.get('tech','')
        ns=e['notes']
        sweep=tech in ['↑','↓']
        if sweep:ns=sorted(ns,key=lambda n:n['s'] if tech=='↑' else -n['s'])
        energy=1.7/np.sqrt(max(1,len(ns)*.7))
        for j,n in enumerate(ns):
            key=n['k'] if 'k' in n else part['open'][n['s']]+n['f']
            v=n.get('v',.88)
            slot=n.get('s',key)
            if id=='drums':
                name=str(key)+('-m' if v<.72 else '')
                voices.append((round(e['t']*SR),'hat' if key in [42,46] else None,key,name,1,0,.12+.98*v))
                continue
            gain=v*bank.get('gain',1)*energy*(.91 if n.get('s',0)>=5 or n.get('h')=='L' else 1)
            root=min(bank['keys'],key=lambda p:(abs(p-key),-p))
            pitch=2**((key-root)/12)
            sustain=.078 if tech=='×' else n['d']
            start=e['t']+j*(.014 if sweep else .003)
            voices.append((round(start*SR),slot,key,str(root),pitch,sustain,gain))
    deadlines={};later={}
    for i in reversed(range(len(voices))):
        at,slot,*_=voices[i]
        if slot is None:continue
        deadlines[i]=later.get(slot,total)
        later[slot]=at
    for i,(at,slot,key,name,pitch,sus,gain) in enumerate(voices):
        src=sample(web/'assets'/bank['dir']/(name+'.mp3'))
        if id=='drums':
            x=src*gain;pan=DRUM_PAN[key]
            if key in (42,46,49,51):x*=1.32
        else:
            pan=PAN[id]
            # The piano and bow recordings contain a short lead-in.
            src=src[round({'piano':.026,'violin':.027,'guitar':.006,'ukulele':.006}[id]*SR):]
            n=round(SR*(sus+(.52 if id=='piano' else .16)))
            t=np.arange(n)/SR
            pos=t*SR*pitch
            if id=='violin' and sus>.4:
                vibrato=np.minimum(1,np.maximum(0,(t-.15)/.14))*11*np.sin(2*np.pi*5.5*t)
                pos=np.cumsum(pitch*2**(vibrato/1200))
            x=np.interp(pos,np.arange(len(src)),src,right=0)
            if id=='piano':
                env=(.55+.45*np.exp(-np.maximum(t-.05,0)/.9))*np.exp(-np.maximum(t-max(sus,.12),0)/.095)
            elif id=='violin':
                env=np.minimum(1,(t/.035)**.68)*np.exp(-np.maximum(t-sus+.025,0)/.037)
                env*=np.minimum(1,np.maximum(0,((sus+.16)-t)/.018))
            else:
                env=np.minimum(t/.002,1)*np.exp(-np.maximum(0,t-sus*.78)/(.015+sus*.026))
            x=x*env*gain
        if i in deadlines:
            release=.006 if id=='drums' else .012
            n=deadlines[i]-at
            if n<len(x):
                x=x[:n+round(SR*release*6)].copy()
                x[n:]*=np.exp(-np.arange(len(x)-n)/(release*SR))
        end=min(total,at+len(x))
        out[at:end]+=position(x[:end-at],pan)
    return out

def polish(id,x):
    if id=='guitar':x=eq(eq(hp(x,68),265,1,-2.7),2200,.85,3.6)
    if id=='ukulele':x=eq(eq(hp(x,235),850,.72,-1.1),4300,.9,3.4)
    if id=='piano':x=eq(eq(hp(x,43),415,.83,-3.7),1650,.7,-1.7)
    if id=='violin':x=eq(eq(hp(x,190),3070,1.1,-2.2),830,.81,1.3)
    if id=='drums':x=eq(eq(eq(hp(x,30),72,.89,1.9),330,1.1,-1.7),5700,1.15,1.85)
    room_gain={'drums':.059,'piano':.081,'guitar':.102,'ukulele':.092,'violin':.143}[id]
    for j in range(2):
        x[:,j]+=room_gain*room(x[:,j],.65 if id!='violin' else .84,.012,13493+602*j)
    return x

def limiter(x,ceiling=.84):
    peak=maximum_filter1d(np.max(abs(x),axis=1),int(SR*.012))
    decay=np.exp(-1/(SR*.048))
    want=np.minimum(1,ceiling/np.maximum(.001,peak))
    smooth=lfilter([1-decay],[1,-decay],1-want)
    gain=np.minimum(want,1-smooth)
    return x*gain[:,None]

def run(root,web,raw=False):
    parts=json.loads((root/'score/parts.json').read_text('utf8'))
    folder=root/'mix'
    folder.mkdir(exist_ok=True)
    drum=parts['drums']['doc'];bar=240/drum['bpm']
    s=lambda b:round(SR*b*bar)
    tracks={}
    for id,part in parts.items():
        path=folder/(id+'-dry.wav')
        if not path.exists() or raw:
            x=render(id,part,web)
            sf.write(path,x,SR,subtype='FLOAT')
        else:x=sf.read(path)[0]
        print(id,'dry chorus',level(x[s(20):s(28)]),'app',level(x[s(20):s(28)]*part['gain']),flush=True)
        x=polish(id,x)
        desired={'drums':-18.5,'guitar':-22.2,'ukulele':-24.1,'piano':-22.9,'violin':-21.1}[id]
        x*=DB(desired-level(x[s(20):s(28)]))
        curve={
            'drums':[(0,-1),(2,-1),(4,-.5),(8,0),(15,0),(16,.5),(18,0),(20,0),(28,.5)],
            'guitar':[(0,2.6),(3.95,2.6),(4,1),(8,0),(15,0),(16,2.6),(18,1),(20,0),(28,.5)],
            'ukulele':[(0,3.6),(5.8,3.6),(6,1.1),(8,0),(16,0),(18,2.2),(19.92,2.2),(20,0),(28,.85)],
            'piano':[(0,1.7),(7.7,1.7),(8,0),(16,0),(18,1.9),(19.85,1.9),(20,0),(28,-.35)],
            'violin':[(0,1.2),(11,1.2),(14.8,.15),(20,0),(27.8,0),(28,.9)]}[id]
        xp,yp=zip(*curve)
        x*=DB(np.interp(np.arange(len(x))/s(1),xp,yp))[:,None]
        # Let the last hit ring. Never cut the decay on the final frame.
        x[-s(.24):]*=np.cos(np.linspace(0,np.pi/2,s(.24)))[:,None]**2
        tracks[id]=x
        sf.write(folder/(id+'.wav'),x,SR,subtype='FLOAT')
    side=np.ones(len(tracks['drums']))
    for e in drum['score']:
        if not any(n['k']==36 for n in e['notes']):continue
        i=round(e['t']*SR);v=side[i:i+round(.18*SR)]
        t=np.arange(len(v))/SR
        v[:]=np.minimum(v,1-.21*np.exp(-t/.055))
    ducked={id:x*(1-(1-side[:,None])*amt) for id,x in tracks.items()
            for amt in [{'piano':1,'guitar':.67,'ukulele':.33}.get(id,0)]}
    total=sum(ducked.values())
    master=limiter(np.tanh(total*1.32)*1.08)
    sf.write(folder/'band.wav',master,SR,subtype='PCM_24')
    print('band rms',level(master),'p',abs(master).max(),'correlation',np.corrcoef(master.T)[0,1])
    for id,x in tracks.items():
        print(id,'mono difference dB',round(level(x.mean(axis=1))-level(x),2))
        sf.write(folder/('minus-'+id+'.wav'),limiter((total-ducked[id])*1.2),SR,subtype='PCM_24')

if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]),'raw' in sys.argv)
