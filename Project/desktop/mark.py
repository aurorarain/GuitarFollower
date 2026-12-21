"""The FretFlow plectrum. Vector silhouette shared with index.html."""
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
HERE=Path(__file__).resolve().parent
def pick():
    N=1024
    scale=N/44
    def xy(p):return ((p[0]+2)*scale,p[1]*scale)
    def contour():
        a=(20,2)
        for b,c,d in [((9,2),(2,5),(2,13.5)),((2,24),(14,41.5),(20,41.5)),
                      ((26,41.5),(38,24),(38,13.5)),((38,5),(31,2),(20,2))]:
            for t in np.linspace(0.,1.,161):
                u=1.-t
                yield xy(u**3*np.array(a)+3*u*u*t*np.array(b)+3*u*t*t*np.array(c)+t**3*np.array(d))
            a=d
    poly=list(contour())
    mask=Image.new('L',(N,N));g=ImageDraw.Draw(mask);g.polygon(poly,fill=255)
    y,x=np.mgrid[0:1:complex(N),0:1:complex(N)]
    t=.65*y+.35*x
    rgb=np.stack([np.interp(t,[.03,.30,.63,.80,1],k) for k in ([255,254,231,247,198],[241,211,168,197,124],[193,143,95,126,75])],axis=-1)
    image=Image.fromarray(np.uint8(rgb)).convert('RGBA')
    g=ImageDraw.Draw(image)
    g.line(poly,fill='#744827',width=23,joint='curve')
    top=[((p[0]-512)*.969+512,(p[1]-512)*.969+512) for p in poly]
    g.line(top,fill='#ffe5b5',width=9,joint='curve')
    for i,h in enumerate([2.45,6.05,10.2,6.05,2.45]):
        x,y=xy((20+(i-2)*4.84,19.7))
        r=1.55*scale
        box=(x-r,y-h*scale-r,x+r,y+h*scale+r)
        g.rounded_rectangle([box[0],box[1],box[2],box[3]+8],radius=r,fill='#ffe7bb')
        g.rounded_rectangle(box,radius=r,fill='#1c2025')
    image.putalpha(mask)
    return image
if __name__=='__main__':
    pick().save(HERE/'mark.ico',sizes=[(i,i) for i in (16,20,24,32,40,48,64,96,128,256)])
