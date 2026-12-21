"""Original procedural dawn plate. Ray-marched cloud banks, eight eroded mountain ranges."""
from pathlib import Path
import sys, os, time
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
import moderngl as gl
import cv2, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
os.environ['FRETFLOW_WORK']=str(P.parent)
sys.path.insert(0,str(PRO/'film'))
from render import PLAIN,assign
cv2.setNumThreads(4)
def gaussian(x,m,w):
    return np.exp(-((x-m)/w)**2)
def band(W,H):
    rng=np.random.default_rng(7006)
    line=np.linspace(0,1,W,dtype='f4')
    x=line[None]
    y=np.linspace(0,1,H,dtype='f4')[:,None]
    image=np.zeros((H,W,4),np.float32)
    def frac(size,slope=.53,init=8,ry=1):
        w,h=size
        res=np.zeros((h,w),np.float32)
        i=0
        while init<w*1.25:
            v=rng.normal(0,1,(max(1,int(init*h*ry/w)),init)).astype('f4')
            res+=slope**i*cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC)
            init*=2;i+=1
        return res
    for i in range(8):
        path=.47-i*.04+.162*gaussian(line,.01+.04*np.sin(i),.19)+.166*gaussian(line,1.-.057*np.sin(1.6*i),.21)
        path+=(.06+.02*(i%2))*gaussian(line,.3+.062*np.sin(i),.085)
        path+=.021*frac((W,1),.53,9)[0]+.008*frac((W,1),.55,39)[0]
        path=gaussian_filter1d(path,sigma=W/3800)
        ridge=path[None,:]
        alpha=np.clip((ridge-y)*H+.5,0.,1.)
        q=np.clip((ridge-y)*10,0.,1.)
        tone=np.array([.49,.532,.534],np.float32)*(.68**i)+np.array([.015,.045,.068],np.float32)
        flame=gaussian(x,.68,.19)[:,:,None]*np.array([.37,.116,-.026],np.float32)*(.73**i)
        fog=(.011+q[:,:,None]**2*.089)*(.966**i)
        dx=np.gradient(gaussian_filter1d(path,W/850))*W
        grad=np.clip(gaussian_filter1d(-dx,W/117)*.53,-.36,1)
        rock=frac((W,H),.62,58,.52)
        light=np.clip((grad[None,:]+.09*rock)*(1-q)**1.6,-.5,1)
        color=tone[None,None,:]+flame+fog+light[:,:,None]*np.array([.115,.062,.023],'f4')*(.83**i)
        color+=np.array([.046,.043,.028],'f4')*(frac((W,H),.47,9,6)[:,:,None]*.6)*(.91**i)
        image[:,:,:3]=image[:,:,:3]*(1.-alpha[:,:,None])+color*alpha[:,:,None]
        image[:,:,3]=np.maximum(image[:,:,3],alpha)
    return np.uint8(np.clip(image*255.,0,255))
class Skies:
    def __init__(self,w,h):
        self.w=w;self.h=h
        self.ctx=c=gl.create_standalone_context(require=330)
        self.prog=c.program(vertex_shader=PLAIN,fragment_shader=(HERE/'horizon.frag').read_text('utf8'))
        self.quad=c.buffer(np.array([[-1,-1],[3,-1],[-1,3]],'f4').tobytes())
        self.plane=c.simple_vertex_array(self.prog,self.quad,'vertex')
        self.fbo=c.simple_framebuffer((w,h),components=3)
        self.field=c.texture3d((128,128,128),1,np.random.default_rng(69183).integers(0,256,(128,128,128),dtype='u1').tobytes())
        self.field.filter=gl.LINEAR,gl.LINEAR
        self.ridges=c.texture((w,h),4,band(w,h).tobytes())
        self.ridges.filter=gl.LINEAR,gl.LINEAR
        self.field.use(0);self.ridges.use(1)
        self.fbo.use()
        print('Sky renderer',c.info['GL_RENDERER'],w,h,flush=True)
    def frame(self,sec):
        assign(self.prog,field=0,ridges=1,viewsize=(self.w,self.h),wind=(sec*.0071,0,sec*.0018),phase=sec)
        self.plane.render()
        return np.frombuffer(self.fbo.read(components=3,alignment=1),np.uint8).reshape(self.h,self.w,3)[::-1]
if __name__=='__main__':
    if '--studies' in sys.argv:
        sky=Skies(960,640)
        for k in [0,100,273,450,606,760]:
            s=time.time()
            x=sky.frame(k)
            Image.fromarray(x).save(P/f'sky{k}.jpg',quality=98)
            print('time',k,time.time()-s,flush=True)
    else:
        directory=P/'skies';directory.mkdir(exist_ok=True)
        sky=Skies(1620,1080)
        for k in range(0,315):
            name=directory/f'a{k:03}.png'
            if name.is_file(): continue
            x=sky.frame(k)
            Image.fromarray(x).save(name,compress_level=2)
            if k%10==0:print('at',k,flush=True)