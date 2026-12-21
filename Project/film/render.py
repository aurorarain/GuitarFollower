"""Rebuild the in-film construction, lighting and detail shots from Sculta's scene."""
from pathlib import Path
import numpy as np, math,sys,re,json,os,time,subprocess
import moderngl as gl
import trimesh
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
DIR=Path(__file__).resolve().parent
sys.path.insert(0,str(DIR))
ROOT=DIR.parents[1]
WORK=Path(os.environ.get("FRETFLOW_WORK","D:/ai_work_space/fretflow_work"))
OUT=WORK/'production'
OUT.mkdir(exist_ok=True,parents=True)
sys.path.insert(0,str(WORK/'packages'/'film'))
APP=ROOT/'弦境便携版'/'FretFlow'
ASSETS=APP/'web/assets'
FF=APP/'bin/ffmpeg.exe'
FPS=30
def clamp(x):return max(0.,min(1.,x))
def smooth(x):
    x=clamp(x)
    return x*x*(3.-2.*x)
def transition(t,a,b):return smooth((t-a)/(b-a))
def lerp(x,y,t):return (1-t)*np.array(x)+t*np.array(y)
def norm(x):return x/np.linalg.norm(x)
def cam(eye,look,up):
    eye=np.asarray(eye,dtype=float)
    forward=norm(eye-look)
    right=norm(np.cross(up,forward))
    actual=np.cross(forward,right)
    mat=np.identity(4);mat[:3,:3]=[right,actual,forward]
    mat[:3,3]=-mat[:3,:3]@eye
    return mat
def perspective(fov,ar,near=2,far=10000.):
    a=1/math.tan(math.radians(fov/2))
    return np.array([[a/ar,0.,0.,0.],[0.,a,0.,0.],[0.,0.,-(far+near)/(far-near),-2*far*near/(far-near)],[0.,0.,-1.,0.]])
def ortho(half,znear=50.,zfar=4400.):
    return np.array([[1./half,0.,0.,0.],[0,1./half,0.,0.],[0.,0.,-2/(zfar-znear),-(zfar+znear)/(zfar-znear)],[0.,0.,0.,1.]])
def orientation(rx,ry,rz):
    a,b,c=np.deg2rad([rx,ry,rz])
    ca,sa=math.cos(a),math.sin(a);cb,sb=math.cos(b),math.sin(b);cc,sc=math.cos(c),math.sin(c)
    return np.array([[cc,-sc,0],[sc,cc,0],[0,0,1.]])@np.array([[1,0,0],[0,ca,-sa],[0,sa,ca]])@np.array([[cb,0,sb],[0,1,0],[-sb,0,cb]])
def projection(pose,ar):
    x,y,z,fovW,rx,ry,rz=pose[:7]
    center=np.array([x,y,z],float)
    view=orientation(rx,ry,rz)
    fov=pose[7] if len(pose)>7 else 26
    eye=center+view[2]*fovW/(ar*2*math.tan(math.radians(fov/2)))
    v=cam(eye,center,view[1])
    return perspective(fov,ar)@v,eye,v[:3,:3],center
types=dict(ebony=1,veneer=2,mahogany=3,silver=4,gold=5,steel=6,bronze=7,nut=8,pearl=9,binding=10,black=11,cedar=12,rosewood=13,ocean=14,spruce=15,inside=16)
def start_shift(name,group):
    num=re.findall('[0-9]+',name)
    i=int(num[0]) if num else 0
    if group==1:
        if name in ('back','backTrim','innerBack'):return (0.0,.42,[0,0,-56])
        if name=='ribs':return (.35,.93,[0,0,0])
        if name.startswith('backBrace'):return (.63+i*.15,.67,[0,0,75.])
        if name.startswith('xBrace'):return (1.46+i*.31,.82,[0,0,110.])
        return (.7,.81,[0,0,67])
    if group==2:return (2.31+.066*['rimBand','outerDark','innerDark','outerPinstripe','soundboard','seam'].index(name),1.08,[0,0,149])
    if group==3:
        if name=='pickguard':return (5.59,.70,[0,-13,46])
        if name.startswith('rosette'):return (3.62+.049*i,.68,[0,0,47+i*2.1])
        return (4.05+.032*i,.58,[0,0,42.])
    if group==4:
        if name=='strapButton':return (5.25,.93,[47,0,0])
        if name.startswith('pin'):return (5.47+.078*i,.69,[.0,0,49.])
        return (4.93+(.36 if name=='bridgeSaddle' else 0.),.82,[0,0,64])
    if group==5:
        if name in ('neck','heelBadge'):return (5.98,1.23,[-280,0,-50])
        return (6.61,1.04,[-48,0,73])
    if group==6:return (6.33 if name=='head' else 6.61,1.07,[-223,0,0 if name=='head' else 42])
    if group==7:
        return (7.34+.086*i+(.25 if not name.startswith('fret') else 0),.66,[0,0,41. if name.startswith('fret') else 22.])
    if group==8:
        back=name.startswith(('peg','tuner','spacer','retainer','gear','coverDisk'))
        return (9.55+.24*(min(i,7-i)-1)+(.0 if back else .31),.89,[0,(1 if i<4 else -1)*(21 if back else 0),-40. if back else 45.])
    return (11.07+.207*(6-i),1.01,[0,(i-3.5)*6.,61])
def geometry():
    scene=trimesh.load_scene(ASSETS/'midnight.glb')
    manifest=json.loads((DIR.parent/'model/parts.json').read_text(encoding='utf8'))
    assert set(scene.graph.nodes_geometry)==set(manifest)
    out=[]
    basis=orientation(90,0,0)
    for name in scene.graph.nodes_geometry:
        transform,geom=scene.graph[name]
        obj=scene.geometry[geom]
        mat=types[manifest[name]['material']]
        group=int(manifest[name]['group'][:2])
        points=(obj.vertices@transform[:3,:3].T+transform[:3,3])@basis.T
        normals=normals0=np.array(obj.vertex_normals)@np.linalg.inv(transform[:3,:3])@basis.T
        normals=normals/np.maximum(1e-9,np.linalg.norm(normals,axis=1)[:,None])
        start,span,delta=start_shift(name,group)
        # Layers can travel differently on the editorial exploded view.
        depthOffset={1:-77,2:20,3:64,4:84,5:-31,6:-14,7:64,8:10,9:148}[group]
        if name.startswith("xBrace"):depthOffset=-24
        if name.startswith(("board","trim","sideLine","heel","purfling")):depthOffset=21
        if group==8:depthOffset=37 if delta[2]>0 else -63
        if name in ("headtop","crest","cover","rail0","rail1","crown"):depthOffset=12
        indices=np.ravel(obj.faces)
        data=np.column_stack((points[indices],normals[indices],np.tile(np.eye(3),(len(obj.faces),1)),np.tile(np.array([mat,start,span,group,*delta,depthOffset]),(len(indices),1))))
        out.append(data.astype('f4'))
    return np.concatenate(out)
PLAIN="""#version 330
in vec2 vertex;
out vec2 uv;
void main(){gl_Position=vec4(vertex,0.,1.);uv=.5*vertex+.5;}
"""
def assign(prog,**kw):
    for k,v in kw.items():
        if k not in prog: continue
        if isinstance(v,np.ndarray) and v.ndim==2:prog[k].write(v.T.astype('f4').tobytes())
        else:prog[k].value=tuple(v) if isinstance(v,(list,tuple,np.ndarray)) else v
class Renderer:
    def __init__(self,w,h,samples):
        self.w,self.h=w,h;self.ar=w/h
        self.ctx=c=gl.create_standalone_context(require=330)
        vs=(DIR/'build.vert').read_text()
        self.main=c.program(vertex_shader=vs,fragment_shader=(DIR/'wood.frag').read_text())
        self.depth=c.program(vertex_shader=vs,fragment_shader='#version 330\nvoid main(){}')
        self.ground=c.program(vertex_shader=PLAIN,fragment_shader=(DIR/'cove.frag').read_text())
        self.post=c.program(vertex_shader=PLAIN,fragment_shader=(DIR/'finish.frag').read_text())
        vbo=c.buffer(geometry().tobytes())
        self.guitar=c.vertex_array(self.main,[(vbo,'3f 3f 3f 4f 4f','xyz','normal','bary','info','enter')])
        self.shadow=c.vertex_array(self.depth,[(vbo,'3f 24x 4f 4f','xyz','info','enter')])
        self.quad=c.buffer(np.array([[-1,-1],[3,-1],[-1,3]],'f4').tobytes())
        self.plane=c.simple_vertex_array(self.ground,self.quad,'vertex')
        self.finish=c.simple_vertex_array(self.post,self.quad,'vertex')
        self.screen=c.simple_framebuffer((w,h),components=4,samples=samples)
        self.scene=c.texture((w,h),4)
        self.tmp=c.framebuffer([self.scene])
        self.rgb=c.simple_framebuffer((w,h),components=3)
        self.shadowSize=4096 if w>1320 else 2048
        self.sm=c.depth_texture((self.shadowSize,self.shadowSize))
        self.sm.repeat_x=False;self.sm.repeat_y=False;self.sm.compare_func='<='
        self.light=c.framebuffer(depth_attachment=self.sm)
        self.graph=c.texture((w,h),4)
        print(c.info['GL_RENDERER'],w,h,'MSAA x',samples,flush=True)
    def frame(self,t,pose,assembly=20.,fly=0.,wire=0.,clay=0.,scan=-10.,blur=1.,vibrate=0.,polish=1.,focus=105.,blue=0.,exposure=.93,art=None,shutter=1.,key=None):
        c=self.ctx; w,h=self.w,self.h
        vp,eye,basis,center=projection(pose,self.ar)
        lightDir=norm(np.array([-.53+.31*math.sin(.32*t),.60+.17*math.cos(.51*t),.91] if key is None else key))
        at=np.array([350.,0.,-36.])
        lightVP=ortho(710.)@cam(at+lightDir*1810,at,[0.,1.,0.])
        self.light.use();self.light.clear(depth=1.)
        c.enable(gl.DEPTH_TEST);c.depth_func='<='
        assign(self.depth,VP=lightVP,assembly=assembly,fly=fly,elapsed=t,vibrate=vibrate)
        self.shadow.render()
        self.screen.use();self.screen.clear(0.,0.,0.,.5,depth=1.)
        c.disable(gl.DEPTH_TEST)
        assign(self.ground,elapsed=t,blueprint=blue,size=(w,h))
        self.plane.render()
        c.enable(gl.DEPTH_TEST);self.sm.use(0)
        assign(self.main,VP=vp,lightVP=lightVP,assembly=assembly,fly=fly,elapsed=t,vibrate=vibrate,
            sun=lightDir,eye=eye,center=center,eyeBasis=basis,occlusion=0,exposure=exposure,focusScale=focus,wire=wire,clay=clay,scan=scan,polish=polish,blueprint=blue,size=(w,h))
        self.guitar.render()
        c.copy_framebuffer(self.tmp,self.screen)
        c.disable(gl.DEPTH_TEST);self.rgb.use()
        self.scene.use(0);self.graph.use(1)
        if art is not None:self.graph.write(art.tobytes())
        assign(self.post,source=0,graphics=1,size=(w,h),blur=blur,printLayer=1. if art is not None else 0.,frame=float(t*FPS),shutter=shutter)
        self.finish.render()
        return np.frombuffer(self.rgb.read(components=3,alignment=1),np.uint8).reshape(h,w,3)[::-1].copy()
if __name__=='__main__' and '--test' in sys.argv:
    r=Renderer(1152,648,4)
    for i,(p,kw) in enumerate([
       ([335,-17,-30,1250,-32,12,11],{}),
       ([543,0,-5,304,-50,25,18],dict(blur=8.,focus=88)),
       ([-68,0,-6,215,-35,-18,16],dict(blur=5.,focus=74)),
       ([338,0,-25,1270,-51,15,9],dict(fly=.82)),
       ([592,-8,-42,774,-39,15,7],dict(assembly=2.08,blue=1.,clay=.51,wire=.24)),
       ([390,-5,-7,1102,-26,-6,11],dict(scan=.81))]):
        frame=r.frame(i+.23,p,**kw)
        Image.fromarray(frame).save(OUT/f'dv{i}.png')
