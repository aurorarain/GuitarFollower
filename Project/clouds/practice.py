"""Use the real WebView2 neck, marker, tablature, playing position and soundhole in a portrait cut."""
from pathlib import Path
import sys,os,time,zipfile
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paper import *
DOC=read(P/'clean.json')
REC=read(P/'journey'/'result.json')[-1]
TICKS={r[0]:r[1:] for r in REC['ticks']}
with zipfile.ZipFile(P/'journey'/'流行的云.fretflow') as z:
    RAW=json.loads(z.read('score.json').decode('utf-8-sig'))
CHORDS=[c['t'] for c in DOC['chords']]
SEG=[s['t'] for s in DOC['segments']]
@lru_cache(20)
def recorded(c):
    r=read(P/'playback'/f'c{c:04}'/'result.json')[-1]
    assert len(r['ticks'])==min(600,7500-c)
    return r['ticks']
def circle_outline(im,x,y,r=7,color=MINT):
    g=ImageDraw.Draw(im)
    for a in range(0,360,60):g.arc([x-r,y-r,x+r,y+r],a,a+37,fill=color,width=3)
def legend(im,y=515):
    dot(im,78,y,8,BRASS); put(im,102,y,'当前指法','med',29,WHITE,space=1)
    circle_outline(im,255,y,9);put(im,280,y,'下一手','med',29,MINT,space=1)
def pulse(im,t,y):
    for k in range(4):
        pct=t*1.2%4
        age=(pct-k)%4
        v=sat(1-age*1.65)
        ra=round(5+v*4)
        dot(im,852+31*k,y,ra,BRASS if int(pct)==k else (115,134,141))
def tab(im,arr,playx,where=887):
    # Keep the six open-string labels and crop the moving staff immediately to their right.
    # 113 is the start of the drawn staff. Always protect the current column and a full beat ahead.
    shift=max(0,int(round(playx-339.)))
    crop=arr[670:987,33:837].copy()
    crop[:,80:]=arr[670:987,113+shift:837+shift]
    crop[:,0:5]=crop[:,5:6]
    im2=cv2.resize(crop,(1080,426),interpolation=cv2.INTER_LANCZOS4)
    place(im,im2,0,where)
def neck(im,arr,y=547):
    # Include the nut and string labels up to fret 10. Highest played note is on fret 10.
    piece(im,arr,(130,211,1252,321),(0,y+16,1080,278))
def rosette(im,arr,x=699,y=1352,s=213):
    source=cv2.resize(arr[211:533,1422:1744],(s,s),interpolation=cv2.INTER_LANCZOS4)
    mask=Image.new('L',(s*2,s*2),0)
    ImageDraw.Draw(mask).ellipse([0,0,s*2-1,s*2-1],fill=255)
    im.paste(Image.fromarray(source),(x,y),mask.resize((s,s),Image.Resampling.LANCZOS))
    ImageDraw.Draw(im).ellipse((x-2,y-2,x+s+2,y+s+2),outline=(189,157,102),width=2)
def note_line(ns):
    return '  +  '.join(str(s['s'])+'弦'+(str(s['f'])+'品' if s['f'] else '空弦') for s in ns)
def hint(ns,tech):
    if tech=='↓':return '向下扫弦'
    if tech=='H':return '击弦'
    if tech=='P':return '勾弦'
    if len(ns)>1:return '同时拨响'
    n=ns[0]
    return ('拇指','无名指','中指','食指','拇指','拇指','拇指')[n['s']]+'拨弦'
def parts(im,arr,ev,y=1355):
    ns=ev['notes']
    rosette(im,arr,x=725,y=y-9,s=207)
    if ev.get('tech')=='↓':m='4 弦扫到 1 弦'
    else:m=note_line(ns)
    put(im,67,y+31,'左手','med',29,ASH,space=2)
    put(im,174,y+31,m,'bold',42,PAPER,maxw=511)
    put(im,67,y+119,'右手','med',29,ASH,space=2)
    h=hint(ns,ev.get('tech'))
    fgs=['P' if n['s']>=4 else ('','A','M','I')[n['s']] for n in ns]
    if h in ('击弦','勾弦'):
        h='不重拨，左手'+h
        put(im,174,y+119,h,'med',36,MINT)
    elif ev.get('tech')=='↓':put(im,174,y+119,h,'med',36,MINT)
    elif len(fgs)==len(set(fgs)):
        val=' + '.join(fgs)
        put(im,174,y+119,val,'num',40,BRASS)
        put(im,206+width(val,'num',40),y+119,h,'med',35,WHITE,maxw=295)
    else:put(im,174,y+119,h,'med',35,WHITE)
    line(im,(67,y+186,679,y+186),(61,79,85),2)
def handwriting(im,title,x,y,n,sp=2,mark=False):
    put(im,x,y,title,'ink',n,PAPER,'l',sp,shadow=.90)
    if mark:seal(im,x+ink(title,'ink',n,sp).width+20,y+6,58)
TIPS=[(1,'岸部真明  作曲'),(3,'金色看现在，青色看下一手'),(5,'每次拨低音时，旋律别断'),(7,'指板数字是指号，谱上是品位'),
  (9,'拇指轻一点，留出高音'),(11,'P 是拇指，I 是食指'),(13,'接下来有击弦和勾弦'),(15,'先击到 2 品，再勾回空弦'),
  (17,'旋律来到 1 弦 5 品'),(19,'小指到 10 品，退回 9 品'),(21,'先听清高音，再接低音'),(23,'换把前，眼睛先看下一手'),
  (25,'相同的旋律，加一条低音'),(27,'两根弦对齐，同时拨响'),(29,'左手靠近品丝，轻轻按实'),(31,'留意下一句的装饰音'),
  (33,'空弦、2 品、再回到空弦'),(35,'击弦要短，拍子不变'),(37,'1 弦 5 品击到 7 品'),(39,'勾弦后，让空弦自然响'),
  (41,'听清每一拍的高音落点'),(43,'换到 10 品前，先松开左手'),(45,'旋律保持连贯，低音收轻'),(47,'先认弦，再看数字'),
  (49,'旋律再来一次，手放松'),(51,'击弦和勾弦只拨第一下'),(53,'用小指完成 5 到 7 品的击弦'),(55,'下一个低音交给拇指'),
  (57,'旋律突出，伴奏轻一些'),(59,'提前看 1 弦上的换把'),(61,'三音一起拨，低音轻一点'),(63,'从高把位回到第 2 品'),
  (65,'最后一遍，轻一点弹'),(67,'留出换把的时间'),(69,'高音不要盖住低音'),(71,'保持节拍，准备收尾'),
  (73,'尾声留白，让和弦响完'),(75,'从 4 弦向下扫，留住余音')]
def cue(t):
    k=int(t*.3+.00001)+1
    return next(s for n,s in reversed(TIPS) if k>=n)
def ruledata(im,t):
    v=bisect.bisect_right(CHORDS,t+.02)-1
    now=DOC['chords'][v]['name']
    nxt=DOC['chords'][v+1]['name'] if v+1<len(CHORDS) else ''
    put(im,67,296, '流行的云','ink',124,PAPER,space=0,shadow=.67)
    seal(im,574,306,62)
    put(im,79,414,cue(t),'med',33,WHITE,space=1,shadow=.87,maxw=624)
    put(im,657,511,now,'num',53,BRASS,'r')
    if nxt:
        line(im,(684,511,718,511),(145,163,161),2)
        line(im,(706,501,718,511),(145,163,161),2)
        line(im,(706,521,718,511),(145,163,161),2)
        put(im,746,511,nxt,'label',39,WHITE)
def numberclock(im,t,y):
    for pos,word in [(68,mv(t)),(897,'04:10')]:
        put(im,pos,y,word,'label',27,FOG)
    for k in range(10):
        x1=164+round(706*(SEG[k]/250))
        x2=164+round(706*((SEG[k+1] if k<9 else 250)/250))
        line(im,(x1,y,x2-5,y),(78,100,108),4)
        play=164+round(706*min(1,t/250))
        if play>=x1:line(im,(x1,y,min(x2-5,play),y),BRASS,4)
    dot(im,164+706*t/250,y,6,BRASS)
def music(k):
    num,t,j,playx,playing=recorded(k//600*600)[k%600]
    assert k==num and playing and abs(t-k/30)<.0001
    arr=rawlong(k)
    im=base(60+t,806)
    ev=DOC['score'][j]
    part=max(0,bisect.bisect_right(SEG,t+.0005)-1)
    bar=min(75,1+k//100)
    header(im,'全曲跟练   /   校订谱',kind='木吉他指弹')
    ruledata(im,t)
    legend(im,511);pulse(im,t,511)
    neck(im,arr,563)
    tab(im,arr,playx+33,886)
    parts(im,arr,ev,1356)
    put(im,67,1589,DOC['segments'][part]['name'],'serifbold',37,BRASS)
    put(im,170,1589,f'第 {bar:02} / 75 小节','med',30,WHITE)
    put(im,938,1591,'标准调弦    D 调    72 BPM','med',27,FOG,'r',1)
    numberclock(im,t,1671)
    put(im,68,1758,'Drifting Clouds','roman',45,(122,144,147))
    put(im,962,1758,'木吉他采样编配  ·  AI 辅助制作','zh',23,ASH,'r',1)
    if k>7476:im=Image.blend(im,Image.new('RGB',(W,H),(4,10,13)),.81*ease(7476,7500,k))
    return im
def practice(i):
    if i<650:
        name='play'+str(i-450).zfill(4)
        headline='先听一遍初稿'
        sub='指板上看指法，六线谱上看品位'
        turn='自动初稿'
    elif i<1337:
        name='slow'+str(i-1070).zfill(4)
        headline='第一遍，放慢练'
        sub='只练开头两小节，听清每次换弦'
        turn='第 1 轮'
    else:
        name='fast'+str(i-1337).zfill(4)
        headline='第二遍，自动提速'
        sub='回到第一拍，速度从 75% 升到 80%'
        turn='第 2 轮'
    arr=readimg(P/'journey'/(name+'.png'))
    t,spd,j,cycles,playx,notes=TICKS[name]
    ev=RAW['tracks']['finger'][j].copy()
    if i>=1070:
        ev['notes']=[n for n in ev['notes'] if [0,64,59,55,50,45,40][n['s']]+n['f'] in notes]
    im=base(i/30,801)
    header(im,'指弹  /  '+turn,kind='流行的云')
    put(im,66,281,headline,'serifbold',82,PAPER,space=0,shadow=.86,maxw=886)
    fade(im,(9,19,26),344,405,.0,.34)
    fade(im,(9,19,26),405,482,.34,.0)
    put(im,71,400,sub,'med',38,WHITE,shadow=.84,space=1,maxw=895)
    legend(im,510)
    put(im,588,510,'原速' if spd==1 else '循环','med',29,FOG)
    put(im,689,510,str(round(spd*100))+'%','num',49,BRASS)
    pulse(im,t,510);neck(im,arr,563);tab(im,arr,playx,886);parts(im,arr,ev)
    put(im,67,1590,'第 '+str(min(2,1+int(t*72/240)))+' 小节','med',31,WHITE)
    put(im,642,1590, '原声播放' if i<650 else '前两小节  /  已改谱','med',29,FOG,'r')
    # Exact transport readout, including the rate from the real player.
    piece(im,arr,(1341,1140,166,72),(710,1558,200,87),12,(51,65,72))
    baseline(im,i,y=1681)
    return im
if __name__=='__main__':
    for i in [450,479,504,606,1120,1405,1584]:practice(i).save(P/f'proof{i:04}.jpg',quality=96,subsampling=0)
    for k in [0,26,385,1468,1888,2196,3200,4256,5576,6099]:
        music(k).save(P/f'full{k:04}.jpg',quality=96,subsampling=0)