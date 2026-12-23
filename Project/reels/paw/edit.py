"""Vertical edit. Use only source video and real app frames in the work directory.
Usage: edit.py WORK FFMPEG [preview|render]. No screen/desktop capture.
"""
import sys, os, math, json, subprocess, bisect
from functools import lru_cache
from pathlib import Path
import numpy as np
import cv2
from PIL import Image,ImageDraw,ImageFont
sys.path.insert(0,str(Path(__file__).resolve().parent))
from master import INTRO,CLIP,HITS,TAIL,FLAGS
from shoot import CUTS,BAR,f,FPS
cv2.setNumThreads(1)
ROOT=Path(sys.argv[1])
FF=sys.argv[2]
WIDTH,HEIGHT=1080,1920
N=INTRO+f(32)
FONT=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
CN=os.environ.get('PAW_FONT',str(FONT/'NotoSansSC-VF.ttf'))
LABEL={'drums':'架子鼓','guitar':'木吉他','ukulele':'尤克里里','piano':'钢琴','violin':'小提琴'}
ROLE={'drums':'定拍','guitar':'低弦','ukulele':'反拍','piano':'跳音','violin':'主旋律'}
EN=dict(zip(LABEL,('DRUMS','GUITAR','UKULELE','PIANO','VIOLIN')))
TINT={'drums':'#ff906f','guitar':'#ffcf86','ukulele':'#6be3bf','piano':'#99bfff','violin':'#ffac79'}
CREAM='#fff5dc';SOFT='#c0c4c2';INK='#10151d';CORAL='#ff835e';MINT='#82e5c9';LEMON='#ffdf87'
SCORES=json.loads((ROOT/'score/parts.json').read_text('utf8'))
TIMES={i:[e['t'] for e in p['doc']['score']] for i,p in SCORES.items()}
def rgb(c):
    return tuple(bytes.fromhex(c[1:])) if isinstance(c,str) else c
def mix(a,b,t):
    return tuple(round(x*(1-t)+y*t) for x,y in zip(rgb(a),rgb(b)))
def clip(t):
    return min(1,max(0,t))
def ease(t):
    t=clip(t)
    return t*t*(3-2*t)
@lru_cache(maxsize=90)
def font(size,weight):
    ft=ImageFont.truetype(CN,size)
    if hasattr(ft,'set_variation_by_axes'):
        ft.set_variation_by_axes([weight])
    return ft
@lru_cache(maxsize=560)
def typeset(s,size,weight,col,stroke):
    ft=font(size,weight)
    x0,y0,x1,y1=ft.getbbox(s,stroke_width=stroke)
    out=Image.new('RGBA',(max(1,x1-x0+4),y1-y0+4))
    ImageDraw.Draw(out).text((2-x0,2-y0),s,font=ft,fill=col,stroke_width=stroke,stroke_fill='#12161e')
    return out
def title(im,xy,s,size,col=CREAM,weight=850,anchor='lm',stroke=0):
    a=typeset(s,size,weight,col,stroke)
    x,y=xy
    x-=a.width*{'l':0,'m':.5,'r':1}[anchor[0]]
    y-=a.height*{'t':0,'m':.5,'b':1}[anchor[1]]
    im.paste(a,(round(x),round(y)),a)
    return a.width
def paw(g,x,y,r,c):
    for dx,dy,rx,ry in [(-.74,-.17,.21,.31),(-.27,-.58,.235,.36),(.27,-.58,.235,.36),(.74,-.17,.21,.31),(0,.35,.61,.46),(-.34,.53,.33,.31),(.34,.53,.33,.31)]:
        g.ellipse((x+(dx-rx)*r,y+(dy-ry)*r,x+(dx+rx)*r,y+(dy+ry)*r),fill=c)
def dot(g,x,y,r,c,outline=None,w=1):
    g.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=outline,width=w)
def picture(a):
    return Image.fromarray(cv2.cvtColor(a,cv2.COLOR_BGR2RGB))
def photo(n):
    frame=cv2.imread(str(ROOT/'source'/f'{n:04}.png'))
    if frame is None:raise FileNotFoundError(n)
    return picture(cv2.resize(frame,(WIDTH,HEIGHT),interpolation=cv2.INTER_CUBIC))
def source():
    dest=ROOT/'source'
    dest.mkdir(exist_ok=True)
    if all((dest/f'{k:04}.png').exists() for k in list(range(CLIP,CLIP+INTRO))+list(range(517,594))):return
    import av
    with av.open(str(ROOT/'corgi.mp4')) as v:
        stream=v.streams.video[0]
        stream.codec_context.thread_count=2
        for frame in v.decode(stream):
            k=round(float(frame.time)*FPS)
            if k>593:break
            if CLIP<=k<CLIP+INTRO or 517<=k<594:
                cv2.imwrite(str(dest/f'{k:04}.png'),frame.to_ndarray(format='bgr24'),[cv2.IMWRITE_PNG_COMPRESSION,1])
def shade(im,top=500,bottom=490,strength=.8):
    z=np.arange(HEIGHT)
    v=((np.clip(1-z/top,0,1)**1.3+np.clip(1-(HEIGHT-z)/bottom,0,1)**1.3)*strength*255).astype('uint8')
    mask=Image.fromarray(v[:,None]).resize(im.size)
    mask.paste(0,(0,1560,1080,1920))
    from PIL import ImageFilter
    mask=mask.resize((135,240)).filter(ImageFilter.GaussianBlur(6)).resize(im.size)
    im.paste(Image.new('RGB',im.size,INK),(0,0),mask)
def countbar(im,t,attacks,x,y,w,compact=False):
    g=ImageDraw.Draw(im)
    active=bisect.bisect_right(attacks,t+.015)-1
    for i,a in enumerate(attacks):
        center=x+round(i*w/(len(attacks)-1))
        gain=clip(1-(t-a)/.21) if i==active else 0
        if i<=active:
            c=LEMON if i==active else CORAL
            paw(g,center,y-round(gain*9),round((22 if compact else 26)+gain*7),c)
        else:dot(g,center,y,7,'#8b9096')
def opening(k):
    im=photo(CLIP+k)
    t=(k+CLIP)/FPS
    # The unmodified watermark is in the lower right. Keep that area clear.
    shade(im,530,345,.61)
    g=ImageDraw.Draw(im)
    title(im,(62,131),'弦境扒万物   /   02',30,CREAM,750,stroke=2)
    title(im,(62,244),'谁把柯基当鼓了？',88,CREAM,940,stroke=4)
    title(im,(62,350),'原片  @小王-',33,CREAM,620,stroke=2)
    if t>HITS[0]-.31:
        g.rounded_rectangle((50,1405,926,1553),45,fill=INK)
        countbar(im,t,HITS,102,1479,608,True)
        title(im,(868,1476),str(max(0,bisect.bisect_right(HITS,t+.015))).zfill(2),71,LEMON,950,'rm')
        g.line((752,1447,752,1511),fill='#4c5158',width=2)
    return im
def pulse(id,t):
    seq=TIMES[id];j=bisect.bisect_right(seq,t+.012)-1
    return clip(1-(t-seq[j])/.26)**2 if j>=0 else 0
@lru_cache(maxsize=14)
def base(tint):
    a=np.zeros((480,270,3),np.float32)
    y,x=np.mgrid[:480,:270]
    a[:]=rgb('#0f131a')
    a+=np.exp(-((y-35)**2/7500+(x-25)**2/22500))[:,:,None]*(np.array(rgb(tint))*.13)
    a+=np.exp(-((y-435)**2/7900+(x-251)**2/28000))[:,:,None]*np.array([2,10,12])
    return Image.fromarray(cv2.resize(a.astype('uint8'),(1080,1920)))
def brand(im,t,big=False):
    g=ImageDraw.Draw(im)
    paw(g,74,81,24,CORAL)
    title(im,(119,81),'弦境扒万物',34,CREAM,880)
    title(im,(329,82),'02',33,CORAL,930)
    title(im,(1004,79),'122.5  BPM',32,LEMON,800,'rm')
    g.line((53,134,1019,134),fill='#41454a',width=2)
    k=round(t/(BAR/16))
    for j in range(16):
        x=555+14*j
        r=5 if j%4==0 else 3
        dot(g,x,81,r,CORAL if j==k%16 else '#74777b' if j%4==0 else '#494e53')
def load(id,k):
    p=ROOT/'shots'/id/f'f{k:05}.jpg'
    a=cv2.imread(str(p))
    if a is None or a.shape[:2]!=(1920,1080):raise ValueError(p)
    return a
def stage(im,a,id,y,h,wide=1080,x=0,tight=False):
    lo,hi=(309,885) if id=='drums' else (343,885)
    if tight:
        lo,hi={'guitar':(417,809),'ukulele':(425,814),'violin':(420,793),'piano':(493,884),'drums':(311,882)}[id]
    sub=a[lo:hi]
    factor=min(wide/1080,h/(hi-lo))
    w1,h1=round(1080*factor),round((hi-lo)*factor)
    if factor!=1:sub=cv2.resize(sub,(w1,h1),interpolation=cv2.INTER_AREA)
    im.paste(picture(sub),(x+(wide-w1)//2,y+(h-h1)//2))
def score(im,a,y=1000):
    im.paste(picture(a[1044:1646,:]),(0,y))
def panel(im,t,y=1712):
    g=ImageDraw.Draw(im)
    for j,id in enumerate(LABEL):
        x=54+192*j
        p=pulse(id,t)
        entered=TIMES[id][0]<=t+.015
        color=TINT[id] if entered else '#555e69'
        g.rounded_rectangle((x,y,x+171,y+7),radius=3,fill=mix('#353c43',color,.47+.53*p if entered else 0))
        g.rounded_rectangle((x,y,x+int(p*165)+5,y+7),radius=3,fill=color)
        title(im,(x,y+44),LABEL[id],32,color,780)
        for z in range(3):
            xx=x+144+z*10
            h=round(5+p*(21+10*math.sin(z*1.6+t*31)))
            g.rounded_rectangle((xx,y+55-h,xx+5,y+55),2,fill=color)
    g.line((54,y+98,1008,y+98),'#4d5459',3)
    x=54+round(954*t/(32*BAR))
    g.line((54,y+98,x,y+98),CORAL,4)
    dot(g,x,y+98,6,CREAM)
    title(im,(54,y+145),'一爪定拍   /   弦境原创',28,SOFT,660)
    title(im,(1009,y+145),str(min(32,int((t+.5/FPS)/BAR)+1)).zfill(2)+'   /   32',27,SOFT,740,'rm')
def mark(im,x,y,text,color):
    a=typeset(text,30,870,INK,0)
    g=ImageDraw.Draw(im)
    g.rounded_rectangle((x,y,x+a.width+44,y+57),radius=16,fill=color)
    title(im,(x+22,y+28),text,30,INK,870)
def solo(k,id,begin):
    t=k/FPS;a=load(id,k);col=TINT[id]
    im=base(col).copy()
    brand(im,t)
    g=ImageDraw.Draw(im)
    i=list(LABEL).index(id)
    y=239+round(20*(1-ease((t-begin*BAR)/.19)))
    title(im,(50,y),LABEL[id],105,CREAM,930)
    title(im,(1007,y+11),ROLE[id],61,col,910,'rm')
    if id=='drums' and k<round(BAR*1.5*FPS):
        countbar(im,t,[j*BAR/8 for j in range(11)],86,367,892,True)
    else:
        title(im,(56,359),'0'+str(i+1)+'    /    '+EN[id],32,col,820)
        title(im,(1004,359),('一爪定拍' if id=='drums' else 'E 小调   ·   4/4'),30,SOFT,680,'rm')
    stage(im,a,id,421,576)
    edge=round(3+5*pulse(id,t))
    g.rectangle((0,419,1079,419+edge),fill=mix('#363941',col,.38+.62*pulse(id,t)))
    score(im,a,1024)
    panel(im,t,1672)
    return im
def caption(k,ids):
    b=(k+.5)/FPS/BAR
    if b<13.5:return '追逐','鼓点追着琴弓跑'
    if b<15:return '急停','准备甩尾'
    if b<18:return '回击','通鼓 × 低弦'
    if b<20:return '反拍','琴键 × 扫弦'
    if b<22:return '追逐','小提琴 × 鼓组'
    if b<24:return '切分','六根弦 × 四根弦'
    if b<26:return '接力','琴键 × 琴弓'
    if b<28:return '冲刺','三件接力'
    return '全员到齐','五件合奏'
def split(k,ids):
    t=k/FPS;label,sub=caption(k,ids)
    im=base(TINT[ids[0]]).copy()
    g=ImageDraw.Draw(im)
    brand(im,t)
    title(im,(48,241),label,95,CREAM,950)
    title(im,(1003,258),sub,44,TINT[ids[0]],830,'rm')
    y=345
    if len(ids)==2:
        for j,id in enumerate(ids):
            a=load(id,k)
            y0=y+j*653
            mark(im,52,y0,LABEL[id],TINT[id])
            title(im,(1005,y0+26),EN[id],29,SOFT,750,'rm')
            stage(im,a,id,y0+72,568)
            if pulse(id,t)>.055:g.rectangle((0,y0+72,9,y0+639),fill=mix('#28313a',TINT[id],pulse(id,t)))
    else:
        for id,y0,h in zip(ids,[336,880,1265],[537,370,382]):
            a=load(id,k)
            stage(im,a,id,y0,h,tight=True)
            mark(im,30,y0+7,LABEL[id],TINT[id])
    panel(im,t,1672)
    return im
def rewind(k):
    t=k/FPS
    inside=t-BAR*15
    times=[BAR*j/16 for j in (2,5,7,9,11)]
    raw=np.interp(inside,[0]+times+[BAR],[17.56]+TAIL+[19.42])
    im=photo(round(raw*FPS))
    shade(im,655,390,.69)
    title(im,(55,147),'原片  @小王-    /    甩尾回放',32,CREAM,670,stroke=2)
    title(im,(50,271),'居然还有尾奏。',93,CREAM,930,stroke=4)
    g=ImageDraw.Draw(im)
    g.rounded_rectangle((49,1396,890,1540),radius=40,fill=INK)
    countbar(im,inside,times,113,1469,378)
    title(im,(833,1467),'通鼓接住',56,LEMON,920,'rm')
    return im
def last(k):
    t=k/FPS;im=base(CORAL).copy();g=ImageDraw.Draw(im)
    brand(im,t)
    title(im,(46,231),'一爪定拍',98,CREAM,930)
    title(im,(1002,241),'五件合奏',49,CORAL,860,'rm')
    for id,x,y,w,h in [('drums',0,328,536,293),('piano',544,328,536,293),
                        ('violin',0,630,1080,356),('guitar',0,1000,1080,354),('ukulele',0,1368,1080,350)]:
        stage(im,load(id,k),id,y,h,w,x,True)
        p=pulse(id,t)
        g.rectangle((x,y,x+int(w-1),y+4),fill=mix('#353c43',TINT[id],.28+.72*p))
    if k>=f(31):
        end=t-31*BAR
        for j in range(3):
            delta=end-j*3*BAR/16
            if delta>=-.012:paw(g,462+80*j,1804,round(26+9*clip(1-delta/.25)),CORAL if j<2 else LEMON)
    else:
        title(im,(540,1790),'弦境原创   /   AI 辅助制作',32,SOFT,660,'mm')
    return im
def frame(n):
    if n<INTRO:return opening(n)
    k=n-INTRO
    begin,end,parts=next((a,b,parts) for a,b,parts in CUTS if f(a)<=k<f(b))
    ids=parts.split()
    if begin==15:im=rewind(k)
    elif len(ids)==1:im=solo(k,ids[0],begin)
    elif len(ids)==5:im=last(k)
    else:im=split(k,ids)
    return im
def cover():
    im=photo(320)
    shade(im,930,870,.92)
    g=ImageDraw.Draw(im)
    mark(im,65,151,'弦境扒万物   02',CORAL)
    title(im,(49,379),'一爪定拍',198,CREAM,960,stroke=5)
    title(im,(64,569),'柯基当鼓，尾巴加花',61,LEMON,920,stroke=4)
    g.rounded_rectangle((56,1388,969,1548),radius=45,fill=INK)
    countbar(im,3,[j/5 for j in range(11)],111,1468,545,True)
    title(im,(914,1463),'122.5 BPM',40,LEMON,940,'rm')
    title(im,(61,1641),'原片  @小王-    /    弦境原创器乐',36,CREAM,700,stroke=2)
    im.save(ROOT/'delivery/一爪定拍 · 封面.jpg',quality=96,subsampling=0)
def review():
    nums=[0,65,128,147,211,273,400,533,688,870,1000,1046,1100,1214,1350,1589,1701,1777,1930,1984]
    for j in range(0,len(nums),10):
        sheet=Image.new('RGB',(350*5,622*2))
        for m,n in enumerate(nums[j:j+10]):
            im=frame(n)
            im.save(ROOT/f'screen-{n}.jpg',quality=93)
            sheet.paste(im.resize((350,622),Image.Resampling.LANCZOS),(m%5*350,m//5*622))
        sheet.save(ROOT/f'cut-{j}.jpg',quality=92)
def render():
    out=ROOT/'delivery/弦境扒万物 #02 · 一爪定拍.mp4'
    args=[FF,'-hide_banner','-loglevel','error','-nostdin','-y','-threads','1','-filter_threads','1',
          '-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','pipe:0','-i',str(ROOT/'reel.wav'),
          '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1',
          '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','veryfast','-threads','2',
          '-crf','16','-maxrate','18M','-bufsize','32M','-g','60','-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
          '-c:a','aac','-ar','48000','-ac','2','-b:a','256k','-movflags','+faststart',str(out)]
    p=subprocess.Popen(args,stdin=subprocess.PIPE,creationflags=FLAGS)
    try:
        for n in range(N):
            if n%180==0:print(n,N,flush=True)
            p.stdin.write(frame(n).tobytes())
    finally:
        p.stdin.close()
        if p.wait():raise RuntimeError('ffmpeg failed')
    print(out,out.stat().st_size)
if __name__=='__main__':
    source()
    cover()
    if 'render' in sys.argv:render()
    else:review()
