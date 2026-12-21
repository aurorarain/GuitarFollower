"""Studio camera for the actual Sculta GLB. The performed notes feed six independent resonators."""
from pathlib import Path
import sys,os,time,math,bisect
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from functools import lru_cache
import cv2,numpy as np
from PIL import Image
cv2.setNumThreads(4)
os.environ['FRETFLOW_WORK']=str(P.parent)
sys.path.insert(0,str(PRO/'film'))
from render import PLAIN,geometry,projection,gl,norm,cam,ortho,assign,transition,smooth,lerp,clamp,Renderer
SHD=PRO/'film'
@lru_cache(4)
def sky(n):
    x=cv2.imdecode(np.fromfile(P/'skies'/f'a{n%315:03}.png','u1'),cv2.IMREAD_COLOR)
    return cv2.cvtColor(x,cv2.COLOR_BGR2RGB)
def background(t):
    u=int(t)
    return cv2.addWeighted(sky(u),1.-(t-u),sky(u+1),t-u,0)
PLUCK=read(P/'plucks.json')
SCORE=read(P/'performance.json')
DURATION={(round(n['t'],4),n['s']):n['d'] for e in SCORE['events'] for n in e['notes']}
def vibration(t):
    items=[(0.,0.,0.)]*6
    for when,at,s,f,m,role,src in PLUCK:
        dt=t-at
        if dt<-.005 or dt>2.9:continue
        duration=DURATION[(round(when,4),s)]
        speed=440*2**((m-69)/12.)/44.
        amp=(.63+s*.132)*math.exp(-3.91*max(0.,dt))*(1.-transition(dt,duration-.05,duration))
        a=2*math.pi*speed*dt
        items[s-1]=(642.*(1.-2.**(-f/12.)),amp*(math.cos(a)+.126*math.sin(a*2.)),amp*.28*math.sin(a*.99))
    return items
class Lens(Renderer):
    def __init__(self,w,h,samples=4):
        self.w,self.h=w,h;self.ar=w/h
        self.ctx=c=gl.create_standalone_context(require=330)
        vs=(SHD/'build.vert').read_text('utf8').replace('uniform mat4 VP, lightVP;', 'uniform mat4 VP, lightVP;\nuniform vec3 notes[6];')
        vs=vs[:vs.index('        float u=v.x/642.;')]+"""        vec3 pluck=notes[clamp(int(s)-1,0,5)];
        float u=clamp((v.x-pluck.x)/(642.-pluck.x),0.,1.);
        float shape=sin(3.14159265*u)+.17*sin(2.*3.14159265*u);
        v.yz+=vibrate*shape*pluck.yz;
"""+vs[vs.index('    }\n    if(gr==1.'):]
        fs=(SHD/'wood.frag').read_text('utf8')
        fs=fs.replace('vec3(.051,.063,.074)','vec3(.051,.063,.074)').replace('vec3(.066,.074,.093)','vec3(.072,.093,.137)').replace('vec3(.91,.62,.32)*fres*.065','vec3(1.,.74,.47)*fres*.14')
        self.main=c.program(vertex_shader=vs,fragment_shader=fs)
        self.depth=c.program(vertex_shader=vs,fragment_shader='#version 330\nvoid main(){}')
        self.ground=c.program(vertex_shader=PLAIN,fragment_shader=(HERE/'stage.frag').read_text('utf8'))
        self.post=c.program(vertex_shader=PLAIN,fragment_shader=(SHD/'finish.frag').read_text('utf8').replace('uv+q*radius*sqrt((float(j)+.5)/19.)/size','clamp(uv+q*radius*sqrt((float(j)+.5)/19.)/size,vec2(0.001),vec2(.999))'))
        geo=geometry()
        vbo=c.buffer(geo.tobytes())
        self.guitar=c.vertex_array(self.main,[(vbo,'3f 3f 3f 4f 4f','xyz','normal','bary','info','enter')])
        self.shadow=c.vertex_array(self.depth,[(vbo,'3f 24x 4f 4f','xyz','info','enter')])
        self.quad=c.buffer(np.array([[-1,-1],[3,-1],[-1,3]],'f4').tobytes())
        self.plane=c.simple_vertex_array(self.ground,self.quad,'vertex')
        self.finish=c.simple_vertex_array(self.post,self.quad,'vertex')
        self.screen=c.simple_framebuffer((w,h),components=4,samples=samples)
        self.scene=c.texture((w,h),4)
        self.tmp=c.framebuffer([self.scene])
        self.rgb=c.simple_framebuffer((w,h),components=3)
        self.shadowSize=4096 if w>=1024 else 2048
        self.sm=c.depth_texture((self.shadowSize,self.shadowSize))
        self.sm.repeat_x=False;self.sm.repeat_y=False;self.sm.compare_func='<='
        self.light=c.framebuffer(depth_attachment=self.sm)
        self.graph=c.texture((w,h),4)
        self.bg=c.texture((1620,1080),3)
        self.bg.repeat_x=False;self.bg.repeat_y=False
        print('Guitar',c.info['GL_RENDERER'],w,h,'MSAA x',samples,'tris',len(geo)//3,flush=True)
    def take(self,cam_t,music_t,pose,**opts):
        data=np.array(vibration(music_t),dtype='f4').tobytes()
        self.main['notes'].write(data);self.depth['notes'].write(data)
        s=background(cam_t*1.61+9.5)
        self.bg.write(s[::-1].tobytes())
        self.bg.use(2)
        assign(self.ground,sky=2,portrait=float(self.ar<.84))
        return self.frame(cam_t,pose,**opts)
def settings(i):
    if 0<=i<70:
        t=i/70
        pose=lerp([483,24,-9,498,-38,18,-51,23],[374,27,-17,672,-21,12,-63,23],t*.56+smooth(t)*.44)
        return 3+t*2.34,(1600+i)/30,pose,dict(blur=7.,focus=129.,vibrate=1.28,exposure=.92)
    if 190<=i<372:
        t=(i-190)/182.
        if i<279:
            v=(i-190)/89
            pose=lerp([566,4,-13,848,-42,1,12,24],[561,14,-12,793,-25,-13,11,24],v)
            opt=dict(blue=.67-.33*v,assembly=.63+5.83*v,clay=.81*(1.-v),wire=.65*(1.-v),blur=2,focus=215)
        else:
            v=(i-279)/93
            pose=lerp([317,-3,-31,1252,-37,21,14,23],[328,-12,-22,1257,-12,0,14,23],v)
            opt=dict(blue=.53-.53*v,scan=-.135+1.92*transition(v,.0,.92),fly=.51*(1.-transition(v,0,.63)),blur=1.6,focus=272.,vibrate=.92)
        return 6.3+6*t,(1600+i)/30,pose,opt
    if 1700<=i<1800:
        v=(i-1700)/100
        pose=lerp([570,18,6,249,-55,-10,16,27],[519,19,1,351,-37,15,10,27],v)
        return 18.+v*3.33,(7400+i-1700)/30,pose,dict(blur=9,focus=107,vibrate=1.64,exposure=.78)
    raise ValueError(i)
def batch(a,b,w,h,samples=4):
    out=P/'guitar';out.mkdir(exist_ok=True)
    lens=Lens(w,h,samples)
    for i in range(a,b):
        f=out/f'r{i:04}.png'
        if f.exists():continue
        t,st,p,opt=settings(i)
        pic=lens.take(t,st,p,**opt)
        Image.fromarray(pic).save(f,compress_level=2)
        if i%20==0:print('capture',i,flush=True)
def studies():
    lens=Lens(540,960,4)
    for i,pose in enumerate([[523,43,-5,461,-38,23,-52,23],[424,17,-5,625,-18,6,-55,22],[316,0,-33,713,-15,18,-70,23],[345,-52,-29,844,-28,-27,-73,23],[538,4,2,269,-52,24,18,27],[412,-42,-31,594,-35,21,-61,20],[550,-68,-21,478,-36,23,-40,24],[386,38,-9,617,-23,-21,-70,23]]):
        pic=lens.take(3.1+i*.28,.18+i*.34,pose,vibrate=1.01,focus=154,blur=5.4)
        Image.fromarray(pic).save(P/f'model{i}.jpg',quality=96)
    lens=Lens(810,480,4)
    for i in [190,222,267,281,318,363]:
        t,st,p,opt=settings(i)
        Image.fromarray(lens.take(t,st,p,**opt)).save(P/f'model{i}.jpg',quality=96)
if __name__=='__main__':
    if '--studies' in sys.argv:studies()
    else:
        batch(0,70,1080,1920)
        batch(190,372,1080,640)
        batch(1700,1800,1080,1920)