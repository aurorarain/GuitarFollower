"""Two print compositions. Render directly from the Sculta scene, no resized screen grabs."""
from pathlib import Path
import sys,os
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paper import *
from guitar import Lens
def background(lens,pose,t):
    pic=lens.take(t,117.123,pose,blur=5.,focus=199,vibrate=.75,exposure=.96)
    return Image.fromarray(pic).resize((1080,1920),Image.Resampling.LANCZOS)
def top(im,full):
    fade(im,(6,16,22),0,617,.51,0)
    fade(im,(6,15,21),1050,1600,0,.95)
    fade(im,(6,15,21),1600,1920,.95,1)
    put(im,948,276,'Drifting Clouds','roman',72,BRASS,'r',1,shadow=.75)
    put(im,951,441,'流行的云','ink',152,PAPER,'r',-3,shadow=.82)
    put(im,895,564,'岸部真明  作曲','med',31,WHITE,'r',2,shadow=.88)
    seal(im,918,562,55)
    logo(im,66,1250,55)
    put(im,135,1250,'弦境','bold',38,PAPER,space=1,shadow=.56)
    line(im,(245,1231,245,1267),FOG,2)
    put(im,276,1250,'指弹跟练' if full else '电脑实测','med',33,PAPER,space=2,shadow=.81)
    put(im,67,1388,'跟弹整首曲子' if full else '自动扒谱，准吗？','serifbold',95,PAPER,shadow=.77,maxw=928)
    put(im,69,1523,'75 小节    /    标准调弦    /    72 BPM' if full else '导入音频    /    听音改谱    /    慢速跟练','med',39,BRASS,space=1,maxw=900,shadow=.83)
    line(im,(72,1635,940,1635),(106,121,118))
    put(im,72,1700,'木吉他采样编配    ·    AI 辅助制作','med',27,FOG,space=1)
    put(im,942,1700,'05:10' if full else '01:00','label',31,BRASS,'r',1)
    return im
def paint(proof):
    lens=Lens(810 if proof else 2160,1440 if proof else 3840,4)
    cases=[
    ([451,35,-11,507,-43,24,-56,21],4.6),
    ([517,13,-12,540,-32,10,-53,23],5.41),
    ([509,31,-11,471,-36,24,-47,25],10.80),
    ([472,11,-21,598,-31,17,-62,21],3.12),
    ([475,15,-11,489,-41,15,-51,23],2.11)]
    if proof:
        for i,(pose,t) in enumerate(cases):
            top(background(lens,pose,t),i%2).save(P/f'jacket{i}.jpg',quality=98,subsampling=0)
    else:
        for j,k in enumerate([2,1]):
            top(background(lens,*cases[k]),j).save(P/f'cover{j}.png',compress_level=6)
if __name__=='__main__':
    paint('--proof' in sys.argv)