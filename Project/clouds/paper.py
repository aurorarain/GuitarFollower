"""Editorial elements drawn at native output resolution."""
from pathlib import Path
import sys,os,math,bisect
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from functools import lru_cache
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageOps
import numpy as np,cv2
cv2.setNumThreads(3)
W,H=1080,1920
FPS=30
PAPER=(255,249,233)
WHITE=(241,243,237)
FOG=(188,204,207)
ASH=(145,166,171)
BRASS=(249,209,148)
GOLD=(255,205,131)
MINT=(132,230,213)
OCEAN=(13,23,29)
ONYX=(13,19,25)
LIGHT=(243,239,227)
DUST=(112,134,142)
FAMILY=SRC if (SRC/'manrope.ttf').exists() else P.parent/'production'
FONTDIR=Path('C:/Windows/Fonts')
def sat(x):return max(0.,min(1.,x))
def smooth(x):
    u=sat(x)
    return u*u*(3.-2.*u)
def ease(a,b,t):return smooth((t-a)/(b-a))
def mix(a,b,t):return a+(b-a)*t
def ramp(a,b,t):return sat((t-a)/(b-a))
def width(s,k,n,sp=0):return round(font(k,n).getlength(s)+sp*(len(s)-1))
@lru_cache(240)
def font(k,n):
    f={'ink': SRC/'MaShanZheng-Regular.ttf','lightink':SRC/'LongCang-Regular.ttf','roman':FAMILY/'instrument.ttf',
       'num':FAMILY/'manrope.ttf','label':FAMILY/'manrope.ttf','small':FAMILY/'manrope.ttf',
       'serif':FONTDIR/'NotoSerifSC-VF.ttf','serifbold':FONTDIR/'NotoSerifSC-VF.ttf',
       'zh':FONTDIR/'NotoSansSC-VF.ttf','med':FONTDIR/'NotoSansSC-VF.ttf','bold':FONTDIR/'NotoSansSC-VF.ttf'}[k]
    face=ImageFont.truetype(str(f),int(n))
    wt={'serif':515,'serifbold':650,'zh':450,'med':570,'bold':700,'num':735,'label':645,'small':505}.get(k)
    if wt:
        try:face.set_variation_by_axes([wt])
        except Exception:pass
    return face
@lru_cache(1300)
def ink(s,style,n,tracking=0):
    ft=font(style,int(n))
    h=int(n*2.32);w=width(s,style,n,tracking)+2*n
    temp=Image.new('L',(w,h))
    d=ImageDraw.Draw(temp);y=h//2
    if tracking:
        x=n
        for a in s:
            d.text((x,y),a,255,font=ft,anchor='lm');x+=ft.getlength(a)+tracking
    else:d.text((n,y),s,255,font=ft,anchor='lm')
    bbox=temp.getbbox()
    return temp.crop(bbox) if bbox else Image.new('L',(1,1))
def put(im,x,y,s,style,n,color=PAPER,anchor='l',space=0,alpha=1,shadow=0,maxw=None):
    if not s or alpha<=.001:return
    n=int(n);layer=ink(str(s),style,n,space)
    while maxw and layer.width>maxw:
        n-=1;layer=ink(str(s),style,n,space)
    dx=round(x-({'l':0,'c':.5,'r':1}[anchor])*layer.width);dy=round(y-layer.height*.5)
    if alpha<.999:layer=layer.point([round(i*alpha) for i in range(256)])
    if shadow:
        pad=11
        a=ImageOps.expand(layer,border=pad).filter(ImageFilter.GaussianBlur(5))
        im.paste((4,13,17),(dx-pad,dy+4-pad,dx+layer.width+pad,dy+4+layer.height+pad),a.point([round(i*shadow*.60) for i in range(256)]))
    im.paste(color,(dx,dy,dx+layer.width,dy+layer.height),layer)
def line(im,box,c,w=1):ImageDraw.Draw(im).line(tuple(map(round,box)),fill=c,width=w)
def dot(im,x,y,r=4,c=BRASS):
    ImageDraw.Draw(im).ellipse((round(x-r),round(y-r),round(x+r),round(y+r)),fill=c)
def logo(im,x,y,s=56):
    a=4
    sz=s*a
    tag=Image.new('RGBA',(sz,sz))
    g=ImageDraw.Draw(tag)
    sides=[]
    for a0,b,c,d in [((0,-.44),(-.48,-.44),(-.54,-.27),(-.36,.04)),((-.36,.04),(-.29,.22),(-.11,.5),(0,.5)),((0,.5),(.11,.5),(.29,.22),(.36,.04)),((.36,.04),(.54,-.27),(.48,-.44),(0,-.44))]:
        for t in np.linspace(0,1,16):
            u=1-t;q=u**3*np.array(a0)+3*t*u*u*np.array(b)+3*u*t*t*np.array(c)+t**3*np.array(d)
            sides.append(tuple((.5+q)*sz))
    g.polygon(sides,fill=BRASS)
    for k in range(-2,3):
        hh=[.23,.146,.067][abs(k)]*sz
        xx=sz*(.5+k*.102);r=.026*sz
        g.rounded_rectangle((xx-r,sz*.465-hh,xx+r,sz*.465+hh),radius=r,fill=OCEAN)
    tag=tag.resize((s,s),Image.Resampling.LANCZOS)
    im.paste(tag,(int(x),int(y-s/2)),tag)
def seal(im,x,y,n=54,word='指弹'):
    z=4;sw=int(n*.65)*z;sh=n*z
    tag=Image.new('RGBA',(sw,sh));d=ImageDraw.Draw(tag)
    red=(170,58,35)
    d.rounded_rectangle((0,0,sw-1,sh-1),radius=z*4,fill=red)
    d.rounded_rectangle((z*1.9,z*1.9,sw-1-z*1.9,sh-1-z*1.9),radius=z*2,outline=(255,228,187),width=z)
    for j,ch in enumerate(word):
        tag2=ink(ch,'serifbold',round(n*.385*z))
        tag.paste((255,241,209),(round((sw-tag2.width)/2),round(sh*(.30+j*.40)-tag2.height/2),round((sw-tag2.width)/2)+tag2.width,round(sh*(.30+j*.40)-tag2.height/2)+tag2.height),tag2)
    tag=tag.resize((sw//z,sh//z),Image.Resampling.LANCZOS)
    im.paste(tag,(x,int(y-n//2)),tag)
def fade(im,color,start,stop,a,b,hor=False):
    l,h=im.size
    start=max(0,round(start));stop=min(l if hor else h,round(stop))
    if stop<=start:return
    x=np.linspace(0.,1.,stop-start)
    x=x*x*(3.-2.*x)
    grad=np.uint8(np.clip(255*(a+(b-a)*x),0,255))
    area=(start,0,stop,h) if hor else (0,start,l,stop)
    mask=Image.fromarray(grad[None,:] if hor else grad[:,None]).resize((area[2]-area[0],area[3]-area[1]))
    im.paste(color,area,mask)
def mv(s):return f'{int(s)//60:02}:{int(s)%60:02}'
def readimg(file):
    blob=np.fromfile(file,np.uint8)
    a=cv2.imdecode(blob,cv2.IMREAD_COLOR)
    if a is None:raise FileNotFoundError(str(file))
    return cv2.cvtColor(a,cv2.COLOR_BGR2RGB)
@lru_cache(24)
def shot(key):return readimg(P/'journey'/(key+'.png'))
def rawlong(k):return readimg(P/'playback'/f'c{k//600*600:04}'/f'f{k:04}.png')
def guitar(i):return Image.fromarray(readimg(P/'guitar'/f'r{i:04}.png'))
@lru_cache(60)
def radiusmask(w,h,r):
    m=Image.new('L',(w*2,h*2))
    ImageDraw.Draw(m).rounded_rectangle((0,0,w*2-1,h*2-1),r*2,fill=255)
    return m.resize((w,h),Image.Resampling.LANCZOS)
def place(im,other,x,y,r=0,edge=None):
    x,y=int(x),int(y)
    if isinstance(other,np.ndarray):other=Image.fromarray(other)
    w,h=other.size
    mask=radiusmask(w,h,r) if r else None
    im.paste(other,(x,y),mask)
    if edge:
        g=ImageDraw.Draw(im)
        g.rounded_rectangle((x,y,x+w-1,y+h-1),radius=r,outline=edge,width=1)
def piece(im,arr,source,dest,r=0,edge=None):
    x,y,w,h=map(round,source);u,v,k,l=map(round,dest)
    assert x>=0 and y>=0 and x+w<=arr.shape[1] and y+h<=arr.shape[0],(source,dest)
    patch=arr[y:y+h,x:x+w]
    if w!=k or h!=l:patch=cv2.resize(patch,(k,l),interpolation=cv2.INTER_AREA if k<w else cv2.INTER_LANCZOS4)
    place(im,patch,u,v,r,edge)
    return lambda p:(round(u+(p[0]-x)*k/w),round(v+(p[1]-y)*l/h))
@lru_cache(4)
def vista(k):
    p=readimg(P/'skies'/f'a{k:03}.png')
    return cv2.resize(p,(1152,768),interpolation=cv2.INTER_AREA)
def dawn(sec,nh=720):
    a=sec*.99+1.
    i=int(a)
    head=cv2.addWeighted(vista(i),1.-(a-i),vista(i+1),a-i,0)
    width=round(36+25*math.sin(sec*.033-1.45))
    head=head[:,width:width+1080]
    if nh!=768:head=cv2.resize(head,(1080,nh),interpolation=cv2.INTER_AREA)
    return Image.fromarray(head)
@lru_cache(2)
def deep():
    yy,xx=np.mgrid[0:H:3,0:W:3]
    glow=np.exp(-((xx-910)/630)**2-((yy-1295)/675)**2)
    t=np.clip((yy-750)/1100,0.,1.)
    x=np.uint8(np.clip(np.array([17,28,35])+glow[:,:,None]*np.array([3,10,12])-t[:,:,None]*np.array([9,14,16]),0,255))
    return Image.fromarray(x).resize((W,H),Image.Resampling.BILINEAR)
def base(sec,depth=680):
    im=deep().copy();head=dawn(sec,depth)
    fade(head,(4,14,21),0,depth*.51,.76,.012)
    fade(head,(5,16,23),0,796,.66,0,True)
    fade(head,(16,27,33),depth*.49,depth*.87,0,1)
    head.paste((16,27,33),(0,round(depth*.87),W,depth))
    im.paste(head,(0,0));return im
def header(im,caption,kind='木吉他指弹',y=144):
    logo(im,60,y,48)
    put(im,122,y,'弦境','bold',36,PAPER,space=1)
    line(im,(224,y-15,224,y+15),(118,142,146),2)
    put(im,253,y,kind,'med',29,WHITE,space=2)
    put(im,964,y,caption,'med',28,FOG,'r',1)
def pen(im,xy,t,click,begin=None,start=None,hold=8):
    x,y=xy
    if begin is None:begin=click-17
    if t<begin or t>click+hold:return
    x0,y0=start or (x-88,y+64)
    pct=ease(begin,click-3,t)
    x=round(mix(x0,x,pct));y=round(mix(y0,y,pct)-12*math.sin(math.pi*pct))
    z=3;spot=Image.new('RGBA',(z*192,z*192));d=ImageDraw.Draw(spot)
    dt=t-click
    if -2<=dt<=hold:
        u=ramp(-2,hold,dt)
        for r,a,k in [(14+30*u,.90,2.5),(7+18*u,.65,1.5)]:
            d.ellipse(((96-r)*z,(96-r)*z,(96+r)*z,(96+r)*z),outline=(*MINT,round((1-u)*a*255)),width=round(k*z))
    outline=[(0,0),(4,37),(12,28),(21,44),(29,40),(20,24),(34,23)]
    pts=[(round((96+u*(.85 if -1<dt<3 else 1))*z),round((96+v*(.85 if -1<dt<3 else 1))*z)) for u,v in outline]
    d.line(pts+[pts[0]],fill=(10,20,21),width=6*z,joint='curve')
    d.polygon(pts,fill=(254,249,229))
    spot=spot.resize((192,192),Image.Resampling.LANCZOS)
    a=sat((t-begin)/4)*sat((click+hold-t)/4)
    if a<.999:spot.putalpha(spot.getchannel('A').point([round(j*a) for j in range(256)]))
    im.paste(spot,(x-96,y-96),spot)
def stem(im,x,y,caption,color=GOLD):
    line(im,(x,y-13,x,y+13),color,3)
    put(im,x+17,y,caption,'med',28,color,space=2)
def baseline(im,i,y=1653,last=1800):
    line(im,(66,y,959,y),(63,82,88),2)
    line(im,(66,y,66+893*sat(i/last),y),BRASS,3)
    dot(im,66+893*sat(i/last),y,4,BRASS)
    put(im,67,y+48,'F r e t F l o w','label',23,ASH)
    put(im,958,y+48,'AI 辅助制作','zh',22,ASH,'r',1)
def render_preview(out,short):
    for i in short:
        a=out(i)
        a.save(P/f'proof{i:04}.jpg',quality=97,subsampling=0)
        print('ok',i,flush=True)