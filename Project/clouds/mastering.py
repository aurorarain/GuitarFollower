"""Reusable frame-based edit and two-track MP4 master."""
from pathlib import Path
import sys,os,subprocess as sp,time
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from practice import music,recorded
from paper import *
CACHE=P/'chunks'
CACHE.mkdir(exist_ok=True)
REEL=ROOT/'Film'/'抖音版-流行的云'
SHORT='01 流行的云 · 60秒扒谱实测.mp4'
LONG='02 流行的云 · 实测与全曲跟练.mp4'
SMALL='流行的云 · 60秒兼容版.mp4'
COVER='流行的云 · 竖屏封面.png'
RANGE=[0,70,190,372,450,650,690,824,938,1070,1337,1587,1700,1800]
PERF=list(range(1800,9300,600))+[9300]
def enc(dest):
    return sp.Popen([str(a) for a in [FF,'-hide_banner','-nostdin','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','pipe:0','-an','-c:v','libx264','-profile:v','high','-level:v','4.1','-crf','15.5','-maxrate','18M','-bufsize','32M','-threads','6','-preset','medium','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,setsar=1','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','60','-x264-params','open-gop=0:force-cfr=1','-movflags','faststart','-video_track_timescale','30000',dest]],stdin=sp.PIPE)
def section(start,end,frame,suffix=''):
    dest=CACHE/f'piece{start:04}{suffix}.mp4'
    if dest.is_file():
        if int(probe(dest)['streams'][0]['nb_frames'])==end-start:return
    tmp=dest.with_suffix('.temp.mp4')
    encoder=enc(tmp)
    t=time.time()
    try:
        for i in range(start,end):
            im=frame(i)
            assert im.size==(1080,1920) and im.mode=='RGB'
            encoder.stdin.write(im.tobytes())
    finally:
        encoder.stdin.close()
        code=encoder.wait()
    assert code==0
    stream=probe(tmp)['streams'][0]
    assert int(stream['nb_frames'])==end-start and stream['r_frame_rate']=='30/1'
    tmp.replace(dest)
    print('segment',dest.name,'frames',end-start,'seconds',round(time.time()-t,2),flush=True)
def perform():
    for a,b in zip(PERF,PERF[1:]):
        section(a,b,lambda j:music(j-1800))
def reel():
    from cutting import film
    for a,b in zip(RANGE,RANGE[1:]):
        section(a,b,film)
    section(1700,1800,lambda j:film(j,extended=True),'-full')
def finish(full=False):
    length=9300 if full else 1800
    wav=P/('complete.wav' if full else 'demo.wav')
    clips=[]
    for a in RANGE[:-1]+(PERF[:-1] if full else []):
        suffix='-full' if a==1700 and full else ''
        s=CACHE/f'piece{a:04}{suffix}.mp4'
        assert s.is_file(),s
        clips.append(s)
    manifest=CACHE/('list-full.txt' if full else 'list-short.txt')
    manifest.write_text(''.join(f"file '{s.name}'\n" for s in clips),encoding='utf8')
    dest=P/(LONG if full else SHORT)
    # Preserve each B frame PTS by copying directly with an accurate segment duration list.
    durations=[int(probe(x)['streams'][0]['nb_frames'])/30 for x in clips]
    assert round(sum(durations)*30)==length
    manifest.write_text(''.join(f"file '{s.name}'\nduration {sec:.9f}\n" for s,sec in zip(clips,durations)),encoding='utf8')
    ff('-f','concat','-safe','0','-i',manifest,'-i',wav,'-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1','-c:v','copy','-video_track_timescale','30000','-c:a','aac','-profile:a','aac_low','-ar','48000','-ac','2','-b:a','256k','-af','volume='+('0.0' if full else '0.68')+'dB','-movflags','+faststart','-brand','mp42',dest)
    info=probe(dest)
    assert len(info['streams'])==2 and int(info['streams'][0]['nb_frames'])==length
    print(dest.name,info['format']['duration'],info['format']['size'],flush=True)
    return dest
def small():
    ff('-i',P/SHORT,'-map','0:v','-map','0:a','-map_metadata','-1','-map_chapters','-1','-vf','scale=720:1280:flags=lanczos+accurate_rnd:out_color_matrix=bt709,setsar=1','-c:v','libx264','-profile:v','main','-level:v','3.1','-g','60','-threads','6','-preset','slow','-crf','17','-maxrate','6000k','-bufsize','12000k','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','copy','-brand','mp42','-movflags','+faststart',P/SMALL)
if __name__=='__main__':
    tasks=sys.argv[1:] or ['reel','perform','short','full','small']
    for task in tasks:
        {'perform':perform,'reel':reel,'short':lambda:finish(False),'full':lambda:finish(True),'small':small}[task]()