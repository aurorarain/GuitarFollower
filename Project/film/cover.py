"""4K key art, rendered directly from the product scene."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from edit import *
from PIL import Image
def poster():
    w,h=3840,2160
    r=Renderer(w,h,4)
    art=plate((w,h))
    g=ImageDraw.Draw(art)
    crest(g,263,208,120)
    text(g,(388,204),'F R E T F L O W     /     A C O U S T I C    S T U D I O','letter',28,AMBER,1,'lm',1)
    text(g,(189,471),'弦境','serif',288,WARM,1,'lm',22)
    text(g,(884,482),'FretFlow','roman',242,AMBER,1,'lm')
    text(g,(218,753),'木吉他离线扒谱与跟练','cn',58,PALE,1,'lm',9)
    text(g,(3600,204),'002','roman',99,WARM,1,'rm',4)
    rule(g,(223,1904),(3617,1904),AMBER,.32,2)
    text(g,(223,1992),'三维建模     /     渲染过程     /     实机演示','cn',41,WARM,.91,'lm',5)
    text(g,(3610,1990),'EVENING   TIDE      •      642  mm      /      22   FRETS','letter',32,AMBER,.92,'rm',4)
    frame=r.frame(6.28,[298,60,-34,1294,-24,6,13,22],blur=1.24,focus=292,art=art,exposure=1.02)
    Image.fromarray(frame).save(RELEASE/'弦境 · 封面.jpg',quality=98,subsampling=0)
if __name__=='__main__':poster()
