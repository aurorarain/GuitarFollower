"""FretFlow · 90 second making-of. Timecode master, art overlays and cut."""
from pathlib import Path
import sys,os,json,math,subprocess,time
from functools import lru_cache
import numpy as np
from PIL import Image,ImageDraw,ImageFont
import cv2
DIR=Path(__file__).resolve().parent
sys.path.insert(0,str(DIR))
from render import ROOT,WORK,OUT,FPS,Renderer,projection,norm,smooth,lerp,clamp,transition,FF,ASSETS
TAKE=WORK/os.environ.get('FRETFLOW_TAKE','take03')
RELEASE=ROOT/'Film'
RELEASE.mkdir(exist_ok=True)
W,H=1920,1080
AMBER=(242,200,135)
TEAL=(147,221,206)
WARM=(250,244,228)
PALE=(195,204,203)
DARK=(12,19,23)
GRAY=(149,167,170)
def latinFonts():
    for filename in ('manrope-latin-wght-normal.woff2','instrument-serif-latin-400-italic.woff2'):
        out=OUT/(filename.split('-')[0]+'.ttf')
        if not out.exists():
            try:
                from fontTools.ttLib import TTFont
                f=TTFont(ASSETS/filename);f.flavor=None;f.save(out)
            except Exception as e: print(str(e))
latinFonts()
@lru_cache(100)
def font(k,n):
    base=Path('C:/Windows/Fonts')
    filenames={'cn':'msyh.ttc','bold':'msyhbd.ttc','thin':'Dengl.ttf','serif':'NotoSerifSC-VF.ttf','roman':'georgiai.ttf','sans':'segoeui.ttf','letter':'segoeuib.ttf','number':'consola.ttf'}
    filename=base/filenames.get(k,'segoeui.ttf')
    if k in ('sans','letter') and (OUT/'manrope.ttf').exists():filename=OUT/'manrope.ttf'
    if k=='roman' and (OUT/'instrument.ttf').exists():filename=OUT/'instrument.ttf'
    if not filename.exists():filename=base/('simsun.ttc' if k=='serif' else 'segoeui.ttf')
    f=ImageFont.truetype(str(filename),n)
    if k in ('sans','letter','serif'):
        try:f.set_variation_by_axes([{'sans':520,'letter':710,'serif':540}[k]])
        except (OSError,ValueError,AttributeError):pass
    return f
def text(g,p,txt,k,n,c=WARM,a=1.,anchor='lm',tracking=0,outline=0):
    f=font(k,n);clr=(*c,round(255*clamp(a)))
    if not tracking:
        g.text(p,txt,font=f,fill=clr,anchor=anchor,stroke_width=outline,stroke_fill=(9,17,20,int(125*a)))
        return
    x,y=p
    lengths=[f.getlength(ch) for ch in txt]
    length=sum(lengths)+(len(txt)-1)*tracking
    if anchor[0]=='m':x-=length/2
    if anchor[0]=='r':x-=length
    for ch,w in zip(txt,lengths):
        g.text((x,y),ch,font=f,fill=clr,anchor='lm')
        x+=w+tracking
def rule(g,p,q,c=AMBER,a=1,w=1):g.line([tuple(p),tuple(q)],fill=(*c,round(a*255)),width=w)
def plate(size):return Image.new('RGBA',size,(0,0,0,0))
def frameArt():return plate((W,H))
def fade(img,a):
    if a<.999:img.putalpha(img.getchannel('A').point([round(i*clamp(a)) for i in range(256)]))
    return img
def tint(img,center,width,opacity,end):
    x,y=center
    w,h=img.size
    if end=='left':
        strip=np.linspace(0,1,w)
        v=np.uint8(np.clip(1.-strip/(width/w),0,1)**1.4*255*opacity)
        mask=Image.fromarray(v[None]).resize((w,h))
    else:
        strip=np.linspace(1,0,h)
        v=np.uint8(np.clip(1.-strip/(width/h),0,1)**1.4*255*opacity)
        mask=Image.fromarray(v[:,None]).resize((w,h))
    layer=Image.new('RGBA',img.size,(6,11,14,0));layer.putalpha(mask)
    img.alpha_composite(layer)
def crest(g,x,y,s,alpha=1):
    points=[]
    for a,b,c,d in [((0,-.44),(-.48,-.44),(-.54,-.27),(-.36,.04)),((-.36,.04),(-.29,.22),(-.11,.5),(0,.5)),((0,.5),(.11,.5),(.29,.22),(.36,.04)),((.36,.04),(.54,-.27),(.48,-.44),(0,-.44))]:
        for t in np.linspace(0,1,30):
            u=1.-t;p=u**3*np.array(a)+3*t*u*u*np.array(b)+3*u*t*t*np.array(c)+t**3*np.array(d)
            points.append((x+p[0]*s,y+p[1]*s))
    g.polygon(points,fill=(*AMBER,round(alpha*255)))
    for k in range(-2,3):
        hh=[.23,.146,.067][abs(k)]*s
        xx=x+k*.102*s
        r=.026*s
        g.rounded_rectangle((xx-r,y-.035*s-hh,xx+r,y-.035*s+hh),radius=r,fill=(*DARK,round(255*alpha)))
def project(p,pose):
    v=projection(pose,W/H)[0]@np.array([*p,1.])
    return np.array([W*(.5+.5*v[0]/v[3]),H*(.5-.5*v[1]/v[3])])
def callout(g,pose,point,corner,label,t):
    x,y=project(point,pose)
    if not(16<x<W-16 and 16<y<H-16):return
    sx,sy=corner
    end=np.array([sx,sy],float)
    mid=np.array([sx+(-1 if sx>x else 1)*68,sy])
    a=transition(t,.0,.55)
    b=transition(t,.43,.79)
    v=lerp((x,y),mid,a)
    rule(g,(x,y),v,TEAL,.69)
    if b>.0:rule(g,mid,lerp(mid,end,b),TEAL,.83)
    g.ellipse((x-7,y-7,x+7,y+7),outline=(*TEAL,192),width=1)
    g.ellipse((x-2.3,y-2.3,x+2.3,y+2.3),fill=(*WARM,246))
    text(g,(sx,sy-24),label,'cn',22,TEAL,b,'rm' if sx>x else 'lm',1)
def header(g,number,english,progress):
    text(g,(104,82),number,'letter',20,AMBER,1,'lm',2)
    rule(g,(152,82),(204,82),AMBER,.75,2)
    text(g,(227,82),english,'letter',19,PALE,1,'lm',4)
    text(g,(1814,82),'FRETFLOW     /     01','letter',16,PALE,.85,'rm',3)
    rule(g,(104,1004),(1816,1004),PALE,.21,1)
    rule(g,(104,1004),(104+1712*clamp(progress),1004),AMBER,.76,2)
def label(g,cn,sub,a,large=False):
    dy=round(11*(1.-a))
    text(g,(104,878+dy),cn,'serif',63 if large else 54,WARM,1.,'lm',3)
    text(g,(106,950+dy),sub,'cn',24,PALE,1,'lm',1)
def bar(g,left,right,y,a=1):
    rule(g,(left,y),(right,y),TEAL,.68*a,1)
    for x in [left,right]:rule(g,(x,y-7),(x,y+7),TEAL,a,2)
def outline(img,t):
    # The same 4 cubic Bezier arcs as the Sculta soundboard, including mirror.
    start=(352,0);coords=[start];controls=[]
    for b,c,d in [((352,86),(385,148),(460,148)),((502,148),(521,120),(565,120)),
                  ((621,120),(629,193),(715,193)),((796,193),(847,129),(847,0))]:
        controls.extend([(start,b),(c,d)])
        for u in np.linspace(0,1,77)[1:]:
            coords.append(tuple((1-u)**3*np.array(start)+3*(1-u)**2*u*np.array(b)+3*(1-u)*u**2*np.array(c)+u**3*np.array(d)))
        start=d
    g=ImageDraw.Draw(img)
    def px(v,side=1):return (1154+(v[0]-600)*1.9,525-side*v[1]*1.9)
    a=transition(t,0.,1.47);b=transition(t,.47,1.94);c=transition(t,.86,2.38)
    for v in [460,565,715]:
        rule(g,px((v,-201)),px((v,201)),TEAL,.19)
    rule(g,px((312,0)),px((876,0)),TEAL,.45)
    for s,k in [(1,a),(-1,b)]:
        for p,q in controls:
            u,v=px(p,s),px(q,s)
            rule(g,u,v,PALE,.38*(1.-.5*b))
            x,y=v
            g.rectangle((x-3,y-3,x+3,y+3),fill=(*PALE,137))
        pts=[px(p,s) for p in coords[:max(2,round(k*len(coords)))]]
        g.line(pts,fill=(*TEAL,235) if s>0 else (*AMBER,229),width=3,joint='curve')
        x,y=pts[-1];g.ellipse((x-6,y-6,x+6,y+6),fill=(*WARM,247))
    for r in [48.5,55.8,60.2,66.6]:
        x,y=px((526,0));r*=1.9
        g.arc((x-r,y-r,x+r,y+r),-89,-89+359.8*c,fill=(*WARM,199),width=2)
    if c>.0:
        bar(g,683,1623,947,c)
        text(g,(1153,918),'495 mm','sans',21,TEAL,c,'mm',2)
        rule(g,(1680,159),(1680,891),TEAL,c*.77)
        for y in (159,891):rule(g,(1674,y),(1686,y),TEAL,c,2)
        text(g,(1700,525),'386 mm','sans',21,TEAL,c,'lm',2)
    text(g,(104,406),'琴身轮廓','serif',60,WARM,1,'lm',4)
    text(g,(106,488),'四段贝塞尔曲线','cn',27,PALE,1.,'lm',1)
    text(g,(106,530),'沿中线镜像闭合','cn',27,PALE,1.,'lm',1)
    text(g,(106,621),'01    /    RESONATOR','letter',18,TEAL,.9,'lm',3)
def coordinate(t,a,b,p,q):
    # retain a small drift through cuts
    x=clamp((t-a)/(b-a))
    return lerp(p,q,.69*x+.31*smooth(x))
def shot(t,art=True):
    image=frameArt() if art else None
    if art:g=ImageDraw.Draw(image)
    def drift(a,b,p,q):return coordinate(t,a,b,p,q)
    opt={}
    if t<3.:
        pose=drift(0,3,[504,20,-4,152,-62,25,29,27],[556,0,-4,254,-42,15,19,27])
        opt.update(blur=9,focus=61,vibrate=.26,exposure=.79,shutter=.22+.78*transition(t,0,.6))
        if art:
            tint(image,(0,0),445,.81,'bottom')
            text(g,(104,915),'Evening Tide','roman',85,WARM,1,'lm')
            text(g,(106,997),'暮 汐      /      木 吉 他 数 字 建 模     01','cn',20,AMBER,.94,'lm',2)
            fade(image,transition(t,.14,.63)*(1.-transition(t,2.58,3)))
    elif t<8.4:
        pose=drift(3,8.4,[280,9,-29,1365,-35,18,12,21],[313,23,-35,1306,-20,4,12,21])
        opt.update(blur=2.3,focus=310)
        if art:
            a=transition(t,3.07,3.78)
            y=int(228+20*(1-a))
            text(g,(106,y-109),'ACOUSTIC   GUITAR   STUDIO','letter',21,AMBER,1.,'lm',6)
            text(g,(98,y),'弦境','serif',124,WARM,1.,'lm',11)
            text(g,(420,y+14),'FretFlow','roman',89,AMBER,1.,'lm')
            text(g,(111,y+126),'离线扒谱    /    三维指法    /    听弹跟练','cn',28,PALE,1.,'lm',1)
            fade(image,a*(1.-transition(t,7.91,8.4)))
    elif t<11:
        pose=[604,0,0,889,-17,0,0]
        opt.update(blue=1.,assembly=-1.)
        if art:
            header(g,'01','SCULTA    /    MODELING',(t-8.4)/20.6)
            outline(image,t-8.4)
            fade(image,transition(t,8.4,8.63)*(1.-transition(t,10.77,11)))
    elif t<29:
        opt.update(blue=1.-.57*transition(t,14,28),blur=1.6,focus=155)
        if t<14.35:
            x=(t-11)/3.35
            pose=drift(11,14.35,[527,-13,-53,890,-27,20,11],[544,-23,-53,838,-43,1,6])
            opt.update(assembly=.10+2.31*x,wire=.57-.36*smooth(x),clay=.61)
            info=(11,14.35,'共鸣箱与音梁','侧板拉伸成形，背板与交叉音梁依次就位')
            mark=([767,144,-16],(1788,270),'侧板  /  2.6 mm')
        elif t<16.95:
            pose=drift(14.35,16.95,[537,18,-27,994,-48,-13,4],[556,-14,-25,846,-32,-16,0])
            opt.update(assembly=2.41+1.38*(t-14.35)/2.60,wire=.09,clay=.52)
            info=(14.35,16.95,'合上面板','音孔直径 97 mm，边缘嵌入多层包边')
            mark=([526,0,-5+149*(1.-transition(opt["assembly"],2.574,3.654))],(235,284),'音孔中心')
        elif t<20.10:
            pose=drift(16.95,20.10,[515,-3,-7,249,-35,22,21],[552,-16,-4,306,-28,-9,9])
            opt.update(assembly=3.79+2.33*(t-16.95)/3.15,blue=.34,clay=.0,blur=4,focus=75)
            info=(16.95,20.10,'镶嵌音孔花环','48 片弧形拼花，间隔嵌入金点与贝母')
            mark=None
        elif t<22.52:
            pose=drift(20.10,22.52,[277,-8,-8,1579,-40,19,4],[315,-14,-14,1325,-24,11,8])
            opt.update(assembly=6.12+1.47*(t-20.10)/2.42,clay=.47,wire=.14)
            info=(20.10,22.52,'装配琴颈','沿截面放样，接合琴头、琴跟与乌木指板')
            mark=([323,-17,-23],(568,224),'琴颈接合处')
        elif t<24.94:
            pose=drift(22.52,24.94,[92,0,3,267,-38,-37,12],[349,-1,2,299,-34,-24,18])
            opt.update(assembly=7.59+2.16*(t-22.52)/2.42,blur=5,focus=95.)
            info=(22.52,24.94,'定位 22 道品丝','按十二平均律计算品距，嵌入日落与水波记号')
            mark=None
        elif t<27.0:
            pose=drift(24.94,27,[-60,-1,-9,305,-40,-18,11],[-78,-3,-6,239,-28,-6,8])
            opt.update(assembly=9.75+1.64*(t-24.94)/2.06,blur=3.7,focus=60)
            info=(24.94,27,'安放六组弦钮','套筒、齿轮、旋钮与压弦柱分层装配')
            mark=None
        else:
            pose=drift(27,29,[369,-6,-13,1090,-51,20,11],[355,-11,-7,1231,-29,9,11])
            opt.update(assembly=11.39+2.25*(t-27)/2.,blue=.22,blur=1.3,focus=200.)
            info=(27,29,'张弦','从上弦枕到下弦枕，标称弦长 642 mm')
            mark=None
        if art:
            a,b,name,sub=info
            tint(image,(0,0),342,.88,'bottom')
            header(g,'01','SCULTA    /    MODELING',(t-8.4)/20.6)
            alpha=transition(t,a,a+.24)*(1.-transition(t,b-.14,b))
            card=frameArt()
            label(ImageDraw.Draw(card),name,sub,alpha)
            image.alpha_composite(fade(card,alpha))
            if mark and a+.48<t<b-.17:
                callout(g,pose,*mark,t-a-.48)
    elif t<33.35:
        pose=drift(29,33.35,[343,-32,-29,1215,-26,-14,7],[347,-31,-26,1201,-31,3,9])
        opt.update(scan=-.18+2.04*transition(t,29.35,33.27),blue=.56-.56*transition(t,29.6,32.7),blur=.68,focus=205.)
        if art:
            tint(image,(0,0),290,.58,'bottom')
            header(g,'02','MODERNGL    /    RENDERING',(t-29)/7.)
            text(g,(100,928),'线框','serif',45,TEAL if t<30.8 else PALE)
            text(g,(240,928),'→','cn',30,GRAY)
            text(g,(321,928),'白模','serif',45,WARM if t>29.76 else PALE)
            text(g,(463,928),'→','cn',30,GRAY)
            text(g,(548,928),'材质与布光','serif',45,AMBER if t>31 else PALE)
            text(g,(1808,935),'362   PARTS     /     22   FRETS','letter',20,PALE,1.,'rm',3)
    elif t<36.:
        pose=drift(33.35,36,[637,13,1,188,-46,-21,16,29],[582,-3,-4,308,-37,7,20,29])
        opt.update(blur=7.,focus=69.,vibrate=.57,exposure=.81)
        if art:
            tint(image,(0,0),380,.8,'bottom')
            header(g,'02','MODERNGL    /    RENDERING',(t-29)/7.)
            label(g,'琴弦入光','实时计算木纹、金属反射与拨弦振动',1.)
            fade(image,1.-transition(t,35.61,36.))
    elif t>=81 and t<85.1:
        pose=drift(81,85.1,[335,-14,8,1365,-49,24,15],[358,-23,-21,1304,-25,-1,7])
        u=transition(t,81.44,84.86)
        opt.update(fly=1.18-1.18*u,blur=1.25,focus=208)
        if art:
            tint(image,(0,0),410,.60,'bottom')
            text(g,(104,93),'EVENING  TIDE     /     No. 01','letter',19,AMBER,1,'lm',4)
            label(g,'暮汐','362 个零件，组成一把可以跟弹的木吉他',1.)
            fade(image,transition(t,81.,81.4)*(1.-transition(t,84.69,85.1)))
    else:
        pose=drift(85.1,90,[288,42,-12,1344,-21,-4,10,24],[289,41,-17,1395,-21,-10,9,24])
        opt.update(blur=2.,focus=320,shutter=1.-transition(t,89.28,90))
        if art:
            a=transition(t,85.1,85.73)
            crest(g,150,173,101)
            text(g,(238,162),'弦境','serif',92,WARM,1.,'lm',7)
            text(g,(475,170),'FretFlow','roman',83,AMBER,1.,'lm')
            text(g,(114,289),'把想弹的那几秒，留在指尖。','cn',34,WARM,1,'lm',4)
            text(g,(113,966),'木吉他练习室     /     WINDOWS   ·   离线版','cn',23,PALE,1,'lm',1)
            text(g,(1808,964),'配乐    《晚风来信》     ·     弦境习作','cn',21,PALE,1,'rm',1)
            fade(image,a)
    return pose,opt,image

def sample(times,name='story',w=960):
    h=round(w*9/16)
    r=Renderer(w,h,4)
    pictures=[]
    folder=OUT/'boards';folder.mkdir(exist_ok=True)
    for t in times:
        pose,opt,layer=shot(t)
        if w!=1920:layer=layer.resize((w,h),Image.Resampling.LANCZOS)
        c=r.frame(t,pose,**opt,art=layer)
        img=Image.fromarray(c)
        img.save(folder/f'{t:06.2f}.png')
        pictures.append(img)
    cols=3
    result=Image.new('RGB',(cols*464,math.ceil(len(pictures)/cols)*267),(6,9,12))
    for i,img in enumerate(pictures):
        result.paste(img.resize((458,258),Image.Resampling.LANCZOS),((i%cols)*464,(i//cols)*267))
    result.save(OUT/(name+'.jpg'),quality=94)
def encoder(dest,w=W,h=H,rate=FPS,crf=15):
    proc=subprocess.Popen(list(map(str,[FF,'-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',rate,'-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-threads',6,'-crf',crf,'-preset','medium','-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g',60,'-movflags','+faststart',dest])),stdin=subprocess.PIPE)
    return proc
def close(p):
    p.stdin.close()
    if p.wait():raise RuntimeError('FFmpeg encoding failed')
def render_scenes(force=False):
    r=Renderer(W,H,8)
    for a,b in [(0,3),(3,8.4),(8.4,11),(11,14.35),(14.35,16.95),(16.95,20.1),(20.1,22.52),(22.52,24.94),(24.94,27),(27,29),(29,33.35),(33.35,36),(81,85.1),(85.1,90)]:
        dest=OUT/('C%04d.mp4'%round(a*FPS))
        working=dest.with_suffix('.unfinished.mp4')
        if dest.exists() and not force:continue
        stamp=time.time()
        p=encoder(working)
        for i in range(round(a*FPS),round(b*FPS)):
            t=i/FPS
            pose,opt,layer=shot(t)
            frame=r.frame(t,pose,**opt,art=layer)
            p.stdin.write(frame.tobytes())
        close(p);working.replace(dest)
        print(dest.name,'%.1f sec'%(time.time()-stamp),flush=True)
if __name__=='__main__':
    if '--sample' in sys.argv:sample([.97,4.31,7.5,10.39,12.02,14.02,15.78,18.93,21.38,23.84,26.39,28.47,30.39,31.48,32.79,34.65,82.06,87.43])
    if '--render' in sys.argv:render_scenes('--force' in sys.argv)

# The UI chapter is sourced only from real captures. Its layout is never repainted.
COPY=[
 (0,4.47,'弹唱','《我不难过》副歌练习版。夹 1 品，用 G 指法起奏。'),
 (4.47,6.68,'看指法','点开和弦，同时看当前和下一手。'),
 (6.68,11.96,'指弹','切到指弹，左手看按位，右手看音孔上的弦号。'),
 (11.96,14.39,'导入','这次只扒木吉他视频的前 24 秒。'),
 (14.39,17.47,'离线扒谱','全程本机处理。这段视频识别出 114 个音符。'),
 (17.47,22.63,'原声跟弹','播放导入的原声，指板和六线谱同步走。'),
 (22.63,26.25,'改谱','点一下待核对音，听原声，把起音对齐拍点。'),
 (26.25,29.33,'拆段','从播放线拆段，按难度找到要练的小节。'),
 (29.33,34.47,'慢练','从 0.65 倍开始，每轮加 0.05 倍，直到原速。'),
 (34.47,36.73,'曲库','回到《我不难过》，这次只练单音。'),
 (36.73,40.97,'听弹','先弹错一次，再连续弹对。这里用吉他采样模拟输入。'),
 (40.97,42.61,'复练','本轮弹对 5 个音，点失误位置就能单独复练。'),
 (42.61,45.01,'导出','带走 PDF 六线谱，也能保存完整工程。')
]
@lru_cache(maxsize=16)
def captions(index):
    a,b,title,body=COPY[index]
    pad=plate((W,98));g=ImageDraw.Draw(pad)
    text(g,(103,46),'03','letter',21,AMBER,1.,'lm',2)
    rule(g,(154,46),(203,46),AMBER,.7,2)
    text(g,(228,45),title,'bold',27,AMBER,1.,'lm',2)
    text(g,(953,45),body,'cn',31,WARM,1,'mm',1)
    text(g,(1813,46),'FRETFLOW    /    LIVE','letter',16,PALE,.88,'rm',3)
    return np.asarray(pad)
def setBG():
    x,y=np.meshgrid(np.linspace(-.5,.5,W),np.linspace(-.5,.5,H))
    v=np.exp(-(((x+.45)/.43)**2+((y+.31)/.57)**2))
    v2=np.exp(-(((x-.45)/.47)**2+((y+.36)/.66)**2))
    rgb=np.array([11,15,18])+np.dstack((v*17.,v*31.,v*36.))+np.dstack((33.*v2,22.*v2,14.*v2))
    return rgb.astype(np.uint8)
def pointer(i,points):
    key=max(0,sum(p[0]<=i for p in points)-1)
    f,x,y,style,button=points[key]
    u=i-f
    visible=1.-transition(u,11,24)
    if key+1<len(points):
        nextT,nx,ny=points[key+1][:3]
        travel=max(4,min((nextT-f)*.89,18+(12*math.hypot(nx-x,ny-y))))
        a=transition(i,nextT-travel,nextT)
        visible=max(visible,transition(i,nextT-travel-4,nextT-travel+3))
        x,y=x+(nx-x)*a,y+(ny-y)*a-.033*math.sin(math.pi*a)
    if key==0:visible=transition(i,3,12)
    return x,y,visible,u if style=='click' else 65
def viewport(t):
    for a,b,x,y,z in [(4.78,6.58,.46,.46,1.34),(12.18,16.64,.5,.5,1.32),(22.96,25.76,.84,.34,1.32),(27.48,29.38,.81,.36,1.27),(34.71,35.8,.50,.48,1.15),(40.92,42.53,.50,.46,1.29),(42.8,44.5,.5,.47,1.34)]:
        if t>=a and t<b:
            s=transition(t,a,a+.35)*(1-transition(t,b-.31,b))
            zoom=1.+(z-1.)*s
            return clamp((x-.5/zoom)*zoom/(zoom-1.+1e-9))*(1.-1./zoom),clamp((y-.5/zoom)*zoom/(zoom-1.+1e-9))*(1.-1./zoom),zoom
    return 0.,0.,1.
def blend(dst,rgba,opacity=1):
    a=rgba[:,:,3:4].astype(np.float32)*(opacity/255.)
    dst[:]=(1.-a)*dst+a*rgba[:,:,:3]
def drawMouse(canvas,x,y,alpha,age):
    if alpha<.01:return
    # High-contrast cursor and short ripple; generated from actual click coordinates.
    temp=canvas.copy()
    x,y=int(x),int(y)
    if 0<=age<=12:
        stroke=1.-age/13
        cv2.circle(temp,(x,y),int(9+age*2.2),AMBER,2,cv2.LINE_AA)
        cv2.circle(temp,(x,y),int(14+age*2.8),tuple(int(v*.62) for v in AMBER),1,cv2.LINE_AA)
        cv2.addWeighted(temp,stroke,canvas,1-stroke,0,temp)
    pts=np.array([[0,0],[2,27],[9,19],[15,31],[20,28],[14,16],[26,15]],'f')
    pts=(pts*(.85 if age<3 else .95)+[x,y]).astype('int32')
    cv2.polylines(temp,[pts],True,(12,18,26),5,cv2.LINE_AA)
    cv2.fillPoly(temp,[pts],(255,243,217),cv2.LINE_AA)
    cv2.addWeighted(temp,alpha,canvas,1.-alpha,0,canvas)
def practice(i,info,base):
    n=i;t=i/FPS
    if 431<=n<495:
        # Hold the actual progress frames briefly to make a sub-second job legible.
        frameEnd=max(433,info[1]['endFrame']-1)
        n=431+int(min(frameEnd-431,(i-431)*(frameEnd-430)/64.))
    raw=cv2.imdecode(np.fromfile(TAKE/f's{n:04d}.png',np.uint8),cv2.IMREAD_COLOR)
    raw=cv2.cvtColor(raw,cv2.COLOR_BGR2RGB)
    im=base.copy()
    x,y,z=viewport(t)
    m=pointer(i,info[-1]['points'])
    h,w=raw.shape[:2]
    d=1712;ch=963
    if z>1.00003:
        mat=np.array([[w/z/d,0,x*w],[0,h/z/ch,y*h]])
        shot=cv2.warpAffine(raw,mat,(d,ch),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
    else:shot=cv2.resize(raw,(d,ch),interpolation=cv2.INTER_AREA)
    drawMouse(shot,(m[0]-x)*d*z,(m[1]-y)*ch*z,m[2],m[3])
    im[17:17+ch,104:104+d]=shot
    cv2.rectangle(im,(103,16),(1816,980),(65,72,74),1,cv2.LINE_AA)
    index=next(k for k,section in enumerate(COPY) if section[0]<=t<section[1])
    a,b=COPY[index][:2]
    alpha=.35+.65*min(transition(t,a,a+.133),1.-transition(t,b-.134,b))
    blend(im[982:],captions(index),alpha)
    cv2.line(im,(0,H-2),(round(W*(t/45.)),H-2),AMBER,2)
    return im
def captureMovie(preview=False):
    base=setBG()
    info=json.loads((TAKE/'result.json').read_text(encoding='utf8'))
    assert info[-1]['f']==1350 and '循环返回起点' in info
    if preview:
        imgs=[]
        for i in [85,174,254,407,472,563,716,867,989,1122,1245,1312]:
            frame=Image.fromarray(practice(i,info,base))
            imgs.append(frame.resize((552,311),Image.Resampling.LANCZOS))
            if i in [174,563,716,1245]:frame.save(OUT/f'practice{i}.png')
        result=Image.new('RGB',(3*560,316*4))
        for k,img in enumerate(imgs):result.paste(img,((k%3)*560,(k//3)*316))
        result.save(OUT/'practice.jpg',quality=94)
        return
    p=encoder(OUT/'C1080.unfinished.mp4')
    for i in range(1350):
        p.stdin.write(practice(i,info,base).tobytes())
        if (i+1)%150==0:print(i+1,flush=True)
    close(p)
    (OUT/'C1080.unfinished.mp4').replace(OUT/'C1080.mp4')
def join():
    parts=sorted(OUT.glob('C[0-9][0-9][0-9][0-9].mp4'))
    assert len(parts)==15
    start=0
    for file in parts:
        cap=cv2.VideoCapture(str(file))
        assert int(file.stem[1:])==start,(file,start)
        start+=int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.release()
    assert start==2700
    txt=OUT/'cutlist.txt'
    txt.write_text(''.join("file '"+file.name+"'\n" for file in parts),encoding='utf8')
    target=OUT/'silent.mp4'
    subprocess.run([FF,'-loglevel','error','-y','-f','concat','-safe','0','-i',txt,'-c:v','copy',target],check=True)
    movie=RELEASE/'弦境 · 从建模到跟弹.mp4'
    chapters=[(0,'暮汐 · 木吉他'),(8400,'琴身、琴颈与六弦建模'),(29000,'从线框到材质与布光'),(36000,'我不难过 · 弹唱与指弹'),(47960,'导入视频与离线扒谱'),(58630,'改谱、拆段与慢练'),(72730,'听弹、复练与导出'),(81000,'整琴装配')]
    marks=OUT/'chapters.ffmeta'
    marks.write_text(';FFMETADATA1\n'+''.join(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={s}\nEND={e}\ntitle={label}\n' for (s,label),(e,_) in zip(chapters,chapters[1:]+[(90000,'')])),encoding='utf8')
    ready=OUT/'finished.mp4'
    subprocess.run([FF,'-loglevel','error','-y','-i',target,'-i',OUT/'master.wav','-f','ffmetadata','-i',marks,'-map','0:v','-map','1:a','-map_chapters','2','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','-metadata','title=弦境 FretFlow · 从建模到跟弹','-metadata','comment=Sculta / ModernGL / Windows WebView2 / FFmpeg',ready],check=True)
    import shutil
    draft=movie.with_suffix('.tmp')
    shutil.copyfile(ready,draft)
    draft.replace(movie)
    print(movie,start,'frames',flush=True)
if __name__=='__main__':
    if '--practice-preview' in sys.argv:captureMovie(True)
    if '--practice' in sys.argv:captureMovie()
    if '--join' in sys.argv:join()
