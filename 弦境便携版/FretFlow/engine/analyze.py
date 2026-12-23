"""Offline transcription for guitar, piano, violin, ukulele and drums. No network calls, no source-file writes."""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import traceback

import numpy as np
import onnxruntime as ort

ort.disable_telemetry_events()

def offline_guard(event,args):
    if event in {"socket.connect","socket.getaddrinfo","socket.sendto","socket.gethostbyname"}:
        raise PermissionError("The local analysis engine does not use the network.")

sys.addaudithook(offline_guard)

ROOT = Path(__file__).resolve().parents[1]
FFMPEG = str(ROOT / 'bin' / 'ffmpeg.exe')
RATE, HOP, CHUNK = 44100, 256, 343980
PITCH_RATE = 22050
BP_LENGTH, TRIM = 43844, 15
BP_STRIDE = BP_LENGTH - 2 * HOP * TRIM
BP_EFFECTIVE = 172 - TRIM * 2
FPS = BP_EFFECTIVE * PITCH_RATE / BP_STRIDE
NAMES = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
MAX_SECONDS = 1200
# Pitch range, HTDemucs 6-stem index (drums, bass, other, vocals, guitar, piano) and label.
INSTRUMENTS = {
    'drums': (36, 51, 0, '鼓组'),
    'guitar': (40, 88, 4, '吉他'),
    'ukulele': (55, 88, 4, '尤克里里'),
    'violin': (55, 100, 2, '小提琴'),
    'piano': (28, 103, 5, '钢琴'),
}


class InputError(Exception):
    pass


def progress(p, detail):
    print(json.dumps({'progress': int(p), 'detail': detail}, ensure_ascii=False), flush=True)


def ffmpeg(options, raw=None):
    cmd = [FFMPEG,'-nostdin','-hide_banner','-loglevel','error','-y','-threads','3'] + options
    r = subprocess.run(cmd, input=raw, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                       creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if r.returncode:
        print(r.stderr[-1200:].decode('utf-8', 'replace'), file=sys.stderr)
        raise InputError('无法读取音轨，请确认文件含有可播放的声音，且未加密。')


def decode(path, dest, start=0, end=0):
    span = end - start if end else MAX_SECONDS + 1
    if start < 0 or span < .25:
        raise InputError('时间范围有误，请把结束位置放在起点之后。')
    # Only local file inputs. Exclude playlist demuxers and attached pictures.
    ffmpeg(['-protocol_whitelist','file','-format_whitelist',
            'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,mp3,flac,wav,aac,ogg,asf,flv,aiff,ape,wv,amr,caf',
            '-ss',str(start),'-i',str(path),'-t',str(min(MAX_SECONDS + 1,span)),
            '-map','0:a:0','-vn','-sn','-dn','-ac','2','-ar',str(RATE),'-f','f32le',str(dest)])
    frames = dest.stat().st_size // 8
    if frames < RATE * .25:
        raise InputError('这一段太短或没有声音，请检查时间范围。')
    if frames > MAX_SECONDS * RATE:
        raise InputError('单次可分析 20 分钟。请在导入设置里指定要练的起止时间。')
    audio = np.memmap(dest, 'float32', mode='r', shape=(frames,2))
    if not np.isfinite(np.max(audio)) or max(abs(float(audio.min())),float(audio.max())) < .0001:
        raise InputError('音轨几乎是静音，请换一段有清晰乐器声的录音。')
    return audio


def encode(arr, path):
    proc = subprocess.Popen([FFMPEG,'-nostdin','-hide_banner','-loglevel','error','-y',
        '-f','f32le','-ar','44100','-ac','2','-i','pipe:0','-threads','1','-c:a','libmp3lame','-b:a','192k',
        '-write_xing','1',str(path)], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    try:
        for i in range(0, len(arr), RATE * 6):
            proc.stdin.write(np.ascontiguousarray(arr[i:i+RATE*6], dtype='float32').tobytes())
    finally:
        proc.stdin.close()
        if proc.wait():
            raise InputError('无法保存音轨，请检查可用磁盘空间。')


def model(name, threads):
    opts = ort.SessionOptions()
    opts.log_severity_level = 3
    limit = int(os.environ.get('FRETFLOW_CPU_THREADS', '6'))
    opts.intra_op_num_threads = max(1, min(limit, threads, (os.cpu_count() or 4) - 1))
    opts.inter_op_num_threads = 1
    opts.add_session_config_entry('session.intra_op.allow_spinning','0')
    return ort.InferenceSession(str(ROOT/'models'/name),opts,providers=['CPUExecutionProvider'])


def separate(audio, folder, stem=4, label='吉他'):
    progress(6,f'正在加载{label}分轨模型')
    net = model('guitar.onnx', 6)
    overlap = CHUNK // 5
    stride = CHUNK - overlap
    n = len(audio)
    out = np.memmap(folder/'stem.pcm',mode='w+',dtype='float32',shape=(n,2))
    fade = (.5 - .5 * np.cos(np.linspace(0, np.pi, overlap, dtype='float32')))[:,None]
    # Use the complete last window when possible. Fade between neighbours at boundaries.
    count = 1 + math.ceil(max(0,n-CHUNK)/stride)
    energy = base = 0.0
    for i in range(count):
        start = stride*i
        stop = min(n,start+CHUNK)
        size = stop-start
        x = np.zeros((1,2,CHUNK),dtype='float32')
        x[0,:,:size] = audio[start:stop].T
        progress(7+61*i/count, f'分离{label}与伴奏   {i+1} / {count}')
        part = net.run(['stems'],{'mix':x})[0][0,stem,:,:size].T.copy()
        if not np.isfinite(part).all():
            raise InputError('这段录音无法分轨。请用「清晰独奏」重新分析。')
        if i:
            k = min(overlap,size)
            part[:k] = part[:k]*fade[:k] + out[start:start+k]*(1-fade[:k])
        out[start:stop] = part
        energy += float(np.sum(part**2))
        base += float(np.sum(x**2))
    db = 10 * math.log10((energy+1e-10)/(base+1e-10))
    progress(69,f'准备{label}独听与伴奏')
    # The isolated instrument and its backing share the original timeline.
    backing = np.memmap(folder/'backing.pcm',mode='w+',dtype='float32',shape=(n,2))
    for a in range(0,n,RATE*10):
        sl = slice(a,a+RATE*10)
        backing[sl] = audio[sl] - out[sl]
    encode(backing,folder/'backing.mp3')
    del backing
    (folder/'backing.pcm').unlink(missing_ok=True)
    gain = min(6., .92/max(.0001,float(out.max()),abs(float(out.min()))))
    if gain != 1:
        out *= gain
    encode(out,folder/'guitar.mp3')
    return out, db


def mono22(audio):
    # Low-pass the waveform before decimating to Basic Pitch's input rate.
    x = audio.mean(axis=1)
    taps = np.sinc(np.arange(-12,13)*.46)*np.hamming(25)
    y = np.convolve(x,(taps/taps.sum()).astype('float32'),mode='same')[::2].copy()
    y *= min(30., .91 / max(.0001,float(y.max()),abs(float(y.min()))))
    return y


def drum_events(x):
    """Find unquantized attacks in overlapping low, snare and metal bands.

    Estimate energy changes at 5 ms intervals in short batches. A local mean
    suppresses decaying cymbals and a relative floor rejects quiet stem bleed.
    The three voices are independent so a kick and hat may start together.
    """
    hop, size = 110, 1024
    hz = PITCH_RATE / hop
    window = np.hanning(size).astype('float32')
    frames = np.lib.stride_tricks.sliding_window_view(
        np.pad(x,(size//2,size//2)),size)[::hop]
    # Kick body, snare body, rattle, upper cymbal wash.
    edges = [1,6,16,52,182,294,476]
    bands = np.empty((len(frames),len(edges)-1),dtype='float32')
    bass = np.empty((len(frames),6),dtype='float32')
    for a in range(0,len(frames),512):
        mag = np.abs(np.fft.rfft(frames[a:a+512]*window,axis=1))
        bass[a:a+512] = mag[:,1:7]
        bands[a:a+512] = np.column_stack([
            np.linalg.norm(mag[:,lo:hi],axis=1) for lo,hi in zip(edges,edges[1:])])
    # Compare with the preceding ~25 ms instead of the preceding frame only.
    rise = np.maximum(bands - np.pad(bands,((5,0),(0,0)))[:-5],0)
    low,body,mid,snap,air,top = rise.T
    envelopes = np.stack((low, np.sqrt((body+mid)*(mid+snap)), top+.32*air),axis=1)
    peaks = np.maximum(np.percentile(envelopes,99.5,axis=0),envelopes.max(axis=0)*.26)
    scale = np.maximum(peaks,.008 * bands.max()+1e-6)
    floor = np.convolve(np.ones(35)/35,np.ones(5)/5)
    candidates = []
    for j,key in enumerate([36,38,42]):
        env = envelopes[:,j] / scale[j]
        local = np.convolve(env,floor,mode='same')
        threshold = np.maximum([.105,.095,.085][j],local*1.55+.018)
        for k in np.flatnonzero((env>threshold)&(env>=np.r_[0,env[:-1]])&(env>np.r_[env[1:],0])):
            # A snare or tom can trigger multiple detectors. Reject spill in
            # adjacent bands, independently of other attacks in the same bar.
            region = slice(max(0,k-3),k+4)
            lo,bo,mi,sn,hi,to = rise[region].max(axis=0)
            if key==36 and lo < max(bo*.66,mi*.78,sn*.65,to*.70):continue
            if key==38 and (mi+sn < .245*lo or bo+mi < .62*to or mi < sn*.23
                            or (bo < mi*.4 and hi+to > mi)):continue
            if key==42 and to < max(.024*lo,.09*bo,.14*mi,.28*sn,.63*hi):continue
            candidates.append((int(k),key,float(env[k])))
    occupied = set()
    keep = []
    for k,key,strength in sorted(candidates,key=lambda h:-h[2]):
        if any((i,key) in occupied for i in range(k-10,k+11)):continue
        occupied.add((k,key))
        keep.append((k,key,strength))
    events = []
    for i,key,strength in sorted(keep):
        t = max(0,(i-1)/hz)
        if not events or t-events[-1]['t']>.035:
            events.append({'t':round(t,4),'notes':[]})
        velocity = round(min(1,.2+.73*strength**.65),2)
        events[-1]['notes'].append({'k':key,'v':velocity,'d':.1,'c':round(min(.92,.37+strength*.62),2)})
    for e in events:
        # A resonant drum with a pitched decay, little hiss and a second
        # strong band is usually a tom. Do not create an extra kick/snare.
        i = round(e['t']*hz)+1
        lo,bo,mi,sn,hi,to = rise[max(0,i-4):i+5].max(axis=0)
        # A simultaneous snare and kick also excite both lower bands,
        # but the snare wires retain a pronounced high-frequency attack.
        wash = bands[i+4:i+14,4:]
        if (bo*.71<lo<bo*2.7 and mi+sn<lo*.65 and hi+to<lo*.104
                and wash.size and wash.mean()<lo*.055
                and any(n['k'] in (36,38) for n in e['notes'])):
            head = max((n for n in e['notes'] if n['k']!=42),key=lambda n:n['v'])
            head['k'] = 48 if bass[i-1:i+7].mean(axis=0).argmax()>=3 else 41
            head['c'] = min(.64,head['c'])
            e['notes'] = [head]+[n for n in e['notes'] if n['k']==42]
        e['notes'].sort(key=lambda n:n['k'])
    return events


def activations(x, from_p=15):
    net = model('notes.onnx', 3)
    buf = np.pad(x,(TRIM*HOP,BP_LENGTH))
    frames, onsets = [], []
    step = max(1, math.ceil(len(x)/BP_STRIDE/55))
    for i,start in enumerate(range(0,len(x),BP_STRIDE)):
        if i % step == 0:
            progress(from_p + (88-from_p)*start/len(x),'识别音高、和弦与起音')
        a = buf[start:start+BP_LENGTH].reshape(1,BP_LENGTH,1)
        f,o = net.run(['StatefulPartitionedCall:1','StatefulPartitionedCall:2'],
                      {'serving_default_input_2:0':a})
        frames.append(f[0,TRIM:-TRIM,:])
        onsets.append(o[0,TRIM:-TRIM,:])
    n = math.ceil(len(x)*FPS/PITCH_RATE)
    return np.concatenate(frames)[:n],np.concatenate(onsets)[:n]


def extract_notes(frames,onsets, threshold=.50, low=40, high=88):
    """Pitch-wise nonmaximum suppression and hysteresis, retaining original timing."""
    notes = []
    for midi in range(low,high+1):
        f,o = frames[:,midi-21],onsets[:,midi-21]
        sm = np.convolve(f,[.2,.6,.2],mode='same')
        rises = np.maximum(0,sm - np.pad(sm[:-3],(3,0)))
        score = np.maximum(o, np.minimum(.74,rises*1.06))
        peaks = np.flatnonzero((score >= threshold) & (score >= np.r_[0,score[:-1]]) &
                               (score > np.r_[score[1:],0]))
        starts = []
        for at in peaks:
            if starts and at-starts[-1] < 7:
                if score[at] > score[starts[-1]]: starts[-1] = int(at)
            else:
                starts.append(int(at))
        # Rescue a sustained, stable pitch whose initial attack is very soft.
        firm = np.flatnonzero((sm >= .42) & (np.r_[0,sm[:-1]] < .42))
        for at in firm:
            if sm[at:at+9].mean()<.44: continue
            left = int(at)
            while left > 0 and sm[left-1]>.26: left -= 1
            if not any(left-6 <= v <= at+8 for v in starts):
                starts.append(left)
        starts.sort()
        for i,a in enumerate(starts):
            bound = starts[i+1] if i+1<len(starts) else len(f)
            if a+4>=bound: continue
            k = a
            off = 0
            while k<bound and off<6 and k-a < FPS*8:
                if sm[k] < .25: off+=1
                else: off=0
                k+=1
            k-=off
            if k-a < 5 or sm[a:k].mean()<.285 or sm[a:min(a+10,k)].max()<.335: continue
            strength = .5*float(max(score[max(0,a-2):a+4]))+.5*float(sm[a:k].mean())
            prev = float(sm[max(0,a-9):a+1].min())
            rise = float(sm[a:a+9].max())-prev
            if prev>.25 and rise<.24 and score[a]<.76 and a>1: continue
            if strength<.385: continue
            t = max(0,a/FPS+.010)
            notes.append([round(t,4),int(midi),round(min(1.,strength),3),round((k-a)/FPS,3)])
    notes.sort()
    selected = []
    for i,note in enumerate(notes):
        t,p,c,d = note
        nearby = [v for v in notes[max(0,i-12):i+12] if abs(v[0]-t)<.042 and v[1]!=p]
        if nearby:
            best = max(nearby,key=lambda v:v[2])
            if any(p-q[1] in (12,19,24) and q[2]>c+.16 and p>69 for q in nearby): continue
            if best[2] > c+.33 and c<.54: continue
            if best[2] > c+.12 and abs(p-best[1])==1 and d<.14: continue
        selected.append(note)
    return selected


def onset_envelope(x):
    window, hop = 1024,220
    f = np.lib.stride_tricks.sliding_window_view(np.pad(x,(512,512)),window)[::hop]
    hann = np.hanning(window).astype('float32')
    prev = np.zeros((1,240),dtype='float32')
    env = []
    for a in range(0,len(f),768):
        spec = np.log1p(np.abs(np.fft.rfft(f[a:a+768]*hann,axis=1)[:,2:242])*3)
        change = np.diff(np.concatenate([prev,spec],axis=0),axis=0)
        env.extend(np.maximum(change,0).mean(axis=1))
        prev = spec[-1:]
    v = np.array(env)
    v = np.maximum(0,v-.6*np.convolve(v,np.full(13,1/13),mode='same'))
    return v/(np.percentile(v,98)+1.e-6),PITCH_RATE/hop


def tempo(x, notes):
    duration = len(x)/PITCH_RATE
    if duration < 2.4: return 90,round(float(notes[0][0]) if notes else 0,3)
    flux, hz = onset_envelope(x)
    attack = np.zeros_like(flux)
    for t,p,c,d in notes:
        k = round(t*hz)
        if k < len(flux):
            attack[k] = max(attack[k],c*(1.25 if p<55 else 1))
    env = np.clip(flux,0,2) + attack*1.5
    smooth = np.convolve(env,np.hanning(11),mode='same')
    smooth -= np.mean(smooth)
    length = 2**math.ceil(math.log2(2*len(smooth)))
    ac = np.fft.irfft(np.abs(np.fft.rfft(smooth,length))**2,n=length)[:850]
    ac /= max(1e-8,ac[0])
    bpm = np.arange(54,189,.1)
    lengths = hz * 60 / bpm
    score = np.zeros_like(bpm)
    for multiple,w in [(1,1.),(2,.68),(3,.38),(4,.52),(.5,.23)]:
        score += w*np.interp(lengths*multiple,np.arange(len(ac)),ac,right=0)
    score *= np.exp(-.36*np.log2(bpm/106)**2)
    best = float(bpm[score.argmax()])
    # The local periodicity may be slightly sharper than the autocorrelation peak.
    trials = np.linspace(best-.95,best+.95,39)
    high = np.flatnonzero(env > np.percentile(env,77))
    t0 = high / hz
    weights = env[high]
    def lock(b):
        u = np.exp(2j*np.pi*t0*(b/60.))
        return abs(weights@u)+.72*abs(weights@(u*u))
    refined = float(max(trials,key=lock))
    if abs(refined-round(refined))<.18: refined=round(refined)
    b = round(refined,1)
    beat = 60/b
    hist = np.bincount(np.round(t0/beat*96).astype(int)%96,weights,minlength=96)
    circ = np.convolve(np.tile(hist,3),np.hanning(19),mode='same')[96:192]
    phase = (int(circ.argmax())/96)*beat
    if phase>beat*.85: phase -= beat
    first = notes[0][0] if notes else 0
    if first>beat: phase += max(0,round((first-phase)/beat))*beat
    if phase < .045: phase = 0
    return b,round(min(phase, max(0,duration-.06)),4)


def harmony(frames, notes, duration, bpm, offset):
    # A 12-bin pitch-class vector per half bar and a time-smoothed chord path.
    beat = 60/bpm
    windows = np.arange(offset,duration,2*beat)
    if len(windows)==0: windows=np.array([0.])
    kinds = [('',(0,4,7)),('m',(0,3,7)),('7',(0,4,7,10)),('maj7',(0,4,7,11)),
             ('m7',(0,3,7,10)),('sus4',(0,5,7)),('sus2',(0,2,7)),('dim',(0,3,6))]
    labels,profiles,penalty = [],[],[]
    for root in range(12):
        for suf,pcs in kinds:
            v = np.zeros(12)
            v[(np.array(pcs)+root)%12]=1
            v[root] = 1.18
            labels.append(NAMES[root]+suf)
            profiles.append(v/np.linalg.norm(v))
            penalty.append(0 if suf in ('','m') else (.035 if len(pcs)==4 else .067))
    profiles = np.array(profiles)
    chroma = np.zeros((len(windows),12))
    bass = np.zeros_like(chroma)
    pitches = np.arange(40,89)
    for i,t in enumerate(windows):
        lo=max(0,round((t-.03)*FPS)) if i else 0
        hi=round((t+2*beat-.03)*FPS)
        f = np.maximum(0,frames[lo:hi,19:68]-.24)
        if not f.size:continue
        chroma[i] = np.bincount(pitches%12,f.mean(axis=0),minlength=12)
        for row in f[::7]:
            nz = np.flatnonzero(row>.15)
            if len(nz): bass[i,pitches[nz[0]]%12]+=1
    for t,p,c,d in notes:
        idx = min(len(windows)-1,max(0,int((t-offset+.035)/(beat*2))))
        chroma[idx,p%12] += c*.10
    aggregate = chroma.sum(axis=0)
    chroma = chroma/np.maximum(np.linalg.norm(chroma,axis=1,keepdims=True),.00001)
    bass /= np.maximum(bass.sum(axis=1,keepdims=True),1)
    local = chroma@profiles.T + .17*np.repeat(bass,len(kinds),axis=1) - penalty
    path = local.copy()
    back = np.zeros_like(path,dtype=int)
    for i in range(1,len(path)):
        prev = path[i-1]
        keep = .135 if i%2 else .074
        best = prev.argmax()
        back[i]=np.where(prev+keep>prev[best],np.arange(len(prev)),best)
        path[i]+=np.maximum(prev,prev[best]-keep)
    route = [int(path[-1].argmax())]
    for i in range(len(path)-1,0,-1): route.append(int(back[i,route[-1]]))
    route.reverse()
    chords = []
    for i,idx in enumerate(route):
        value = float(local[i,idx])
        name = labels[idx]
        if i and name==chords[-1]['name']:continue
        chords.append({'t':round(float(windows[i]),4) if i else 0,'name':name,
                       'c':round(max(.01,min(.99,value)),2)})
    profiles = (np.array([6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]),
               np.array([6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]))
    scores = [(np.dot(aggregate,np.roll((v-v.mean())/v.std(),root)),NAMES[root]+('m' if k else ''))
              for k,v in enumerate(profiles) for root in range(12)]
    return chords,max(scores)[1]


def sections(notes, chords, duration, bpm, offset):
    """Prefer bar lines near a rest, chord change or new phrase."""
    bar=240/bpm
    points=[0.]
    t=np.asarray([n[0] for n in notes])
    while points[-1]+bar*5.25 < duration:
        expected=round((points[-1]-offset)/bar)+4
        options=[]
        for k in (expected-1,expected,expected+1):
            start=offset+k*bar
            if start < points[-1]+bar*2 or start>duration-bar: continue
            at = np.searchsorted(t,start-.07)
            rest = min(bar*.4,start-t[at-1]) if at else 0
            change = any(abs(c['t']-start)<.12 for c in chords)
            score = rest/bar + .13*change - .22*abs(k-expected)
            options.append((score,start))
        if not options:break
        points.append(max(options)[1])
    return [{'t':round(float(t),4),'name':'乐句 '+str(i+1).zfill(2)} for i,t in enumerate(points)]


def analyze(src,folder,mode,start=0,end=0,instrument='guitar'):
    low,high,stem_index,label=INSTRUMENTS.get(instrument,INSTRUMENTS['guitar'])
    folder.mkdir(parents=True,exist_ok=True)
    progress(1,'读取本地音轨')
    audio=decode(src,folder/'audio.pcm',start,end)
    duration=len(audio)/RATE
    progress(4,'保留原声')
    encode(audio,folder/'original.mp3')
    use_stem=mode=='mix'
    db=0
    warning=''
    if use_stem:
        stem,db=separate(audio,folder,stem_index,label)
        signal=mono22(stem)
        del stem
        if db < -24:
            warning=f'{label}声部很弱，当前仅为原声的参考编配，请先听原声核对。'
            signal=mono22(audio)
    else:
        signal=mono22(audio)
    base=mono22(audio) if use_stem else signal
    del audio
    if instrument=='drums':
        progress(73,'寻找底鼓、军鼓和镲片的起音')
        events=drum_events(signal)
        if use_stem and not warning and len(events)<max(2,duration*.18):
            warning='鼓组分轨的击打较少，已从原声估计鼓点，请试听核对。'
            events=drum_events(base)
            signal=base
        if not events:
            raise InputError('没有检测到清晰的鼓点，请换用鼓声更明显的片段。')
        notes=[[e['t'],n['k'],n['c'],n['d']] for e in events for n in e['notes']]
        progress(90,'对齐鼓点与节拍')
        bpm,offset=tempo(signal,notes)
        # Version 1 reserves a chord/key even for an unpitched score.
        chords,key=[{'t':0,'name':'C','c':1}],'C'
    else:
        frames,onsets=activations(signal,72 if use_stem else 10)
        notes=extract_notes(frames,onsets,low=low,high=high)
        if use_stem and not warning and len(notes)<max(2,duration*.18):
            warning=f'未识别到足够的{label}音，已从原声生成参考编配。'
            frames,onsets=activations(base,88)
            notes=extract_notes(frames,onsets,low=low,high=high)
        if not notes:
            raise InputError(f'没有检测到可用的{label}音。请换用有清晰旋律的片段，或选择「清晰独奏」再试。')
        progress(90,'对齐节拍，分析和弦')
        bpm,offset=tempo(base,notes)
        chords,key=harmony(frames,notes,duration,bpm,offset)
    progress(96,'寻找乐句边界')
    wave=[round(float(v),4) for v in np.abs(base[:len(base)//1800*1800].reshape(1800,-1)).max(axis=1)]
    user_data={'version':1,'title':src.stem,'duration':round(duration,5),'bpm':bpm,
               'offset':offset,'meter':4,'key':key,'capo':0,'wave':wave,
               'notes':notes,'chords':chords,'segments':sections(notes,chords,duration,bpm,offset),
               'stem':use_stem,'sourceStart':start,'stemDb':round(db,1),'warning':warning}
    if instrument=='drums': user_data.update(score=events,draft=True,practiceMode='kit')
    if instrument!='guitar': user_data['instrument']=instrument
    (folder/'score.json').write_text(json.dumps(user_data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    progress(100,'琴谱已就绪')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('folder',type=Path)
    parser.add_argument('mode',choices=['mix','direct'])
    parser.add_argument('start',type=float,nargs='?',default=0)
    parser.add_argument('end',type=float,nargs='?',default=0)
    parser.add_argument('instrument',nargs='?',default='guitar',choices=sorted(INSTRUMENTS))
    args=parser.parse_args()
    try:
        analyze(args.source,args.folder,args.mode,args.start,args.end,args.instrument)
    except InputError as err:
        progress(-1,str(err))
        sys.exit(2)
    except Exception:
        traceback.print_exc()
        progress(-1,'分析中断。请确认文件可读、有足够空间，或换用清晰独奏模式。')
        sys.exit(3)
    finally:
        for name in ['audio.pcm','stem.pcm','backing.pcm']:
            try: (args.folder/name).unlink(missing_ok=True)
            except OSError: pass
