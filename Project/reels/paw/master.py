"""Master music and video separately. The local source clip is never packaged."""
import json,subprocess,sys,zipfile,hashlib
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sound import limiter,DB
SR=44100
FPS=30
INTRO=135
CLIP=256
HITS=[10.341,10.591,10.820,11.075,11.304,11.559,11.808,12.058,12.297,12.537,12.791]
TAIL=[17.834,18.164,18.388,18.613,18.817]
FLAGS=0x8004000 if sys.platform=='win32' else 0

def ffmpeg(ff,options):
    p=subprocess.run([str(ff),'-hide_banner','-y','-nostdin','-threads','2','-filter_threads','1',*map(str,options)],
                     stdout=subprocess.PIPE,stderr=subprocess.PIPE,creationflags=FLAGS)
    if p.returncode:raise RuntimeError(p.stderr.decode('utf8','replace')[-1600:])
    return p

def measure(ff,file):
    p=ffmpeg(ff,['-i',file,'-vn','-af','loudnorm=I=-14:LRA=9:TP=-1.5:print_format=json','-f','null','-'])
    text=p.stderr.decode('utf8','replace')
    data=json.loads(text[text.rindex('{'):text.rindex('}')+1])
    return {k:float(data['input_'+k]) for k in ('i','tp','lra')}

def mastered(ff,work,x,level=-14):
    tmp=work/'check.wav'
    sf.write(tmp,x,SR,subtype='FLOAT')
    values=measure(ff,tmp)
    return x*DB(min(level-values['i'],-2.05-values['tp']))

def sha(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def run(work,ff):
    dist=work/'delivery'
    dist.mkdir(exist_ok=True)
    doc=json.loads((work/'score/parts.json').read_text('utf8'))
    intro=round(INTRO*SR/FPS)
    offset=round(CLIP*SR/FPS)
    y=ffmpeg(ff,['-v','error','-i',work/'corgi.mp4','-vn','-ar',SR,'-ac',2,'-f','f32le','pipe:1'])
    source=np.frombuffer(y.stdout,dtype='float32').reshape(-1,2)
    clip=source[offset:offset+intro].copy()
    clip=sosfilt(butter(2,48,fs=SR,btype='highpass',output='sos'),clip,axis=0)
    clip[:480]*=np.linspace(0,1,480)[:,None]
    clip[-2900:]*=np.linspace(1,0,2900)[:,None]**1.3
    clip=mastered(ff,work,limiter(clip),-15.2)
    band,sr=sf.read(work/'mix/band.wav')
    assert sr==SR
    music=mastered(ff,work,band)
    song=dist/'一爪定拍 · 纯音乐.wav'
    sf.write(song,music,SR,subtype='PCM_24')
    print(song.name,measure(ff,song))
    # During the rewind, keep the five drums from the original arrangement.
    # The only borrowed audio is the short opening with its native sync.
    reel=np.concatenate([clip,music])
    n=round(len(reel)*FPS/SR)
    samples=n*(SR//FPS)
    reel=np.pad(reel[:samples],((0,max(0,samples-len(reel))),(0,0)))
    reel=mastered(ff,work,reel)
    sf.write(work/'reel.wav',reel,SR,subtype='PCM_24')
    print('reel',n,len(reel)/SR,measure(ff,work/'reel.wav'),flush=True)
    print('first kick after #11',round(CLIP/FPS+INTRO/FPS-HITS[-1],5))
    pack=work/'practice'
    pack.mkdir(exist_ok=True)
    files=[]
    for id,part in doc.items():
        title='一爪定拍 · '+part['name']
        d=part['doc']
        d['title']=title
        project=pack/(title+'.fretflow')
        with zipfile.ZipFile(project,'w',zipfile.ZIP_DEFLATED,compresslevel=8) as z:
            z.writestr('score.json',json.dumps(d,ensure_ascii=False,separators=(',',':')).encode('utf8'))
        with zipfile.ZipFile(project) as z:
            assert z.testzip() is None and json.loads(z.read('score.json'))==d
        files.append((project,'弦境工程/'+project.name))
        for suffix in ('mid','musicxml','txt'):
            files.append((work/'score'/(id+'.'+suffix),'分谱/'+title+'.'+suffix))
        minus=pack/('留出'+part['name']+'.mp3')
        x,sr=sf.read(work/'mix'/('minus-'+id+'.wav'))
        assert sr==SR
        sf.write(work/'practice.wav',mastered(ff,work,x,-14),SR,subtype='PCM_24')
        ffmpeg(ff,['-i',work/'practice.wav','-map_metadata','-1','-ar',SR,'-threads','1','-c:a','libmp3lame','-b:a','224k',minus])
        files.append((minus,'四件伴奏/'+minus.name))
    guide=pack/'从这里开始.txt'
    guide.write_text("""一爪定拍  /  弦境扒万物 02
弦境原创练习曲，AI 辅助编配制作。E 小调，4/4，122.5 BPM，共 32 小节。

在弦境 2.2.0 或更新版本中导入任一 .fretflow，可试听五件合奏。点左下角的音轨选择「乐队伴奏」留出自己，或选示范只听当前声部。也可直接在曲库里打开《一爪定拍》。从「五件合奏」切换声部时，内置曲会保留时间位置和循环段。独立工程的修改只存在当前工程中。
开头两小节只有鼓组，木吉他从第 3 小节、尤克里里从第 5 小节、钢琴从第 7 小节进入。小提琴从第 8 小节结尾弱起。第 16 小节只剩五下鼓点，最后一小节三击收住。
先用 0.75 倍速练习。鼓组可分「鼓身」「镲片」练习，回到全鼓组后按 W，用屏幕鼓垫或提示的字母键敲齐每一组。没有麦克风也能练。
四件伴奏目录的 MP3 供其他播放器使用。文件名写的是留给你演奏的乐器。五轨来自同一份谱，均不含歌词、演唱或视频原声。MIDI 鼓轨为通道 10，MusicXML 使用无固定音高打击乐记谱。
鼓采样为 Karoryfer Big Rusty Drums（CC0），钢琴和小提琴采用 VSCO 2 CE 采样，尤克里里借用尼龙弦采样。采样来源和许可详见随附说明。
""",'utf-8-sig')
    files.append((guide,guide.name))
    licenses=Path(__file__).resolve().parents[3]/'弦境便携版/FretFlow/licenses'
    for name in ('Big-Rusty-Drums.txt','VSCO2-piano-violin.txt','FluidR3-GM.txt'):
        files.append((licenses/name,'采样许可/'+name))
    dest=dist/'一爪定拍 · 五份分谱与伴奏.zip'
    with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for file,arc in files:z.write(file,arc)
    with zipfile.ZipFile(dest) as z:assert z.testzip() is None
    print('study pack',len(files),dest.stat().st_size,sha(dest))
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
