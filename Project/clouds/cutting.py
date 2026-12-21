"""The recorded flow. Rectangles and action targets are from the real player and editor."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paper import *
from practice import REC,TICKS,RAW,DOC,practice,tab,neck
BTN={b['id']:b['box'] for b in REC['positions']}
EVENT={z['id']:z for z in REC['steps']}
SUBTITLES=[
(0,70,'流行的云','一首木吉他曲，怎么变成能跟弹的谱？'),
(70,102,'导入一整首','选一段干净的木吉他音频'),
(102,190,'选「清晰吉他」','起止时间留空，就能扒整首'),
(190,372,'本地自动扒谱','等待时，看一眼指板模型怎么做'),
(372,450,'六线谱出来了','75 小节，自动分成 19 个乐句'),
(450,650,'先听一遍初稿','指板上看指法，六线谱上看品位'),
(650,690,'先看「待核对」','点一下，跳到没听准的音'),
(690,779,'这个低音要再拨吗？','对照原声，听 6 弦 3 品的余音'),
(779,849,'低音不用重拨','删去重复低音，顺手修完前两小节'),
(849,938,'单独练这两小节','在第 3 小节前拆开，再回开头循环'),
(938,1070,'从 75% 起步','打开每轮循环提速，设好起始速度'),
(1070,1337,'第一遍，放慢练','只练开头两小节，听清每次换弦'),
(1337,1587,'第二遍，自动提速','回到第一拍，速度从 75% 升到 80%'),
(1587,1700,'把谱带走','弦境工程可接着改，PDF 可以打印'),
(1700,1800,'流行的云','岸部真明 作曲 · 木吉他采样编配')]
def boxat(key,fx=.5,fy=.5):
    x,y,w,h=BTN[key]
    return x+w*fx,y+h*fy
def tap(im,T,key,i,c,begin=None,s=None,fx=.5,fy=.5):
    xy=T(boxat(key,fx,fy))
    pen(im,xy,i,c,begin,s)
def mark(im,t,xy,w,h,first,last,alpha=.76):
    v=min(ease(first-3,first+3,t),ease(last+3,last-3,t))
    if v<=0:return
    x,y=xy;g=Image.new('RGBA',im.size);d=ImageDraw.Draw(g)
    d.rounded_rectangle((x-w/2,y-h/2,x+w/2,y+h/2),radius=min(14,h*.3),outline=(*GOLD,round(255*alpha*v)),width=3)
    im.paste(g,(0,0),g)
def overview(im,arr,top=543,wide=1048,left=16):
    height=round(wide*1232/1760)
    return piece(im,arr,(0,0,1760,1232),(left,top,wide,height),16,(103,114,112))
def inset(im,arr,crop,width,y,left=None,r=15):
    if left is None:left=round((W-width)/2)
    h=round(width*crop[3]/crop[2])
    return piece(im,arr,crop,(left,y,width,h),r,(82,97,100))
def intro(i):
    im=guitar(i)
    fade(im,(3,13,20),0,655,.57,.0)
    fade(im,(3,13,20),1140,1750,0,.88)
    fade(im,(3,13,20),1750,1920,.88,.93)
    u=ease(-7,17,i)
    put(im,684,205,'Drifting Clouds','roman',63,BRASS,'c',1,shadow=.8)
    put(im,683,342+(1-u)*18,'流行的云','ink',149,PAPER,'c',-2,shadow=.9)
    seal(im,927,457,62)
    put(im,887,456,'岸部真明  作曲','med',32,WHITE,'r',2,shadow=.95)
    q=ease(1,17,i)
    put(im,66,1375+12*(1-q),'把这首曲子','serifbold',79,PAPER,'l',0,shadow=.9)
    put(im,66,1494+15*(1-q),'变成能跟弹的谱','serifbold',91,BRASS,'l',0,shadow=.92)
    logo(im,67,1630,46)
    put(im,130,1630,'弦境','bold',34,WHITE)
    line(im,(229,1614,229,1646),ASH,2)
    put(im,258,1630,'木吉他采样编配  ·  电脑实测','med',30,WHITE,space=2)
    put(im,69,1734,'AI 辅助制作','zh',24,FOG)
    return im
def heading(i,nav,nh=800):
    a,b,title,sub=next(r for r in SUBTITLES if r[0]<=i<r[1])
    im=base(i/30,nh)
    header(im,nav,'流行的云')
    fade(im,(7,17,23),319,404,.02,.38);fade(im,(7,17,23),404,508,.38,0.)
    y=round(9*(1.-ease(a-1,a+10,i)))
    put(im,65,283+y,title,'serifbold',83,PAPER,space=1,shadow=.85,maxw=875)
    put(im,69,404+y,sub,'med',39,WHITE,space=1,shadow=.85,maxw=885)
    baseline(im,i,y=1683)
    return im
def bottom(im,topic,line1,y=1457):
    stem(im,66,y,topic)
    put(im,65,y+85,line1,'med',40,PAPER,space=1,maxw=858)
def import_show(i):
    im=heading(i,'01   /   导入')
    if i<102:
        arr=shot('studio')
        overview(im,arr,521,1060,10)
        stem(im,65,1353,'右上角')
        T=inset(im,arr,(1205,3,450,81),848,1414,left=65)
        mark(im,i,T(boxat('studio')),93,109,74,100)
        tap(im,T,'studio',i,94,71,(362,1575))
    else:
        arr=shot('import' if i<139 else 'direct')
        T=inset(im,arr,(529,265,702,702),889,493,left=64,r=29)
        tap(im,T,'import',i,135,104,(245,680),.65)
        tap(im,T,'direct',i,185,151,T(boxat('import',.65)))
        if i<138:
            mark(im,i,T(boxat('import')),805,132,110,136)
        else:
            mark(im,i,T(boxat('direct')),217,75,153,187)
        put(im,65,1468,'流行的云.wav','bold',48,BRASS,space=1)
        put(im,67,1558,'04:10   /   48 kHz   /   24 bit','small',36,FOG,space=2)
    return im
def analysis(i):
    im=deep().copy()
    v=guitar(i)
    fade(v,(17,28,35),0,119,1,0)
    fade(v,(17,28,35),521,640,0,1)
    im.paste(v,(0,167))
    header(im,'02   /   扒谱','流行的云',133)
    term=next(s for a,s in [(218,'建模  /  琴箱与音梁'),(248,'建模  /  装配面板'),(279,'建模  /  镶嵌与琴桥'),(304,'建模  /  琴身与琴颈'),(345,'渲染  /  线框到木纹'),(372,'渲染  /  材质与布光')] if i<a)
    put(im,67,765,term,'med',31,BRASS,space=2)
    put(im,960,765,'Sculta   /   ModernGL','label',25,FOG,'r',1)
    line(im,(66,826,954,826),(65,86,89),1)
    put(im,66,917,'本地自动扒谱','serifbold',73,PAPER,space=1)
    seconds=(i-190)/30
    put(im,950,928,f'{seconds:.1f} s','num',42,MINT,'r',1)
    k=max(0,min(len(REC['importFrames'])-2,bisect.bisect_right([f[1] for f in REC['importFrames']],seconds*1000+55)-1))
    job=REC['importFrames'][k][0]
    arr=shot(job)
    inset(im,arr,(529,411,702,410),898,1028,left=60,r=30)
    put(im,65,1615,'整首 4 分 10 秒，本机实测约 6 秒','zh',31,FOG,space=2)
    baseline(im,i,y=1683)
    return im
def result(i):
    im=heading(i,'02   /   扒谱')
    arr=shot('analyzed' if i<402 else 'idle')
    T=overview(im,arr,506,1064,8)
    if i<414:
        put(im,66,1353,'自动初稿','bold',42,BRASS)
        put(im,70,1459,'D 大调     72 BPM     4/4 拍','med',45,PAPER,space=1)
        put(im,69,1569,'还有 85 处待核对，先听一遍','med',36,FOG,space=1)
    else:
        stem(im,66,1342,'原声对照')
        T=inset(im,arr,(631,1123,506,109),808,1402,left=93)
        tap(im,T,'idle',i,445,416,(760,1521))
    return im
def locate(i):
    im=heading(i,'03   /   校对')
    arr=shot('home')
    overview(im,arr,498,1064,8)
    stem(im,66,1336,'点击「待核对」')
    T=inset(im,arr,(1341,524,410,83),849,1394,left=62)
    tap(im,T,'home',i,685,653,(223,1567))
    mark(im,i,T(boxat('home')),302,93,655,688)
    return im
def correction(i):
    im=heading(i,'03   /   校对')
    if i<727:name='review'
    elif i<779:name='audition'
    elif i<798:name='clean1'
    elif i<814:name='clean2'
    elif i<826:name='clean3'
    elif i<837:name='clean4'
    else:name='clean5'
    arr=shot(name)
    if i<779:
        T=inset(im,arr,(34,665,711,326),895,500,left=57)
        mark(im,i,T((427,927)),59,55,693,775)
        T=inset(im,arr,(1274,664,472,545),558,959,left=59)
        for j,(a,s) in enumerate([(1020,'第 1 小节'),(1111,'1.69 秒'),(1210,'6 弦 3 品')]):
            put(im,666,a,s,'med',37 if j<2 else 43,FOG if j<2 else BRASS)
        line(im,(664,1278,927,1278),(76,100,104),2)
        if i<729:
            put(im,667,1358,'先听原声','med',39,WHITE)
        elif i<767:
            put(im,665,1355,'原声试听','med',39,MINT)
            wav=RAW['wave']
            a0=1.6963-.125;pct=ramp(728,767,i)
            for j in range(40):
                k=min(len(wav)-1,round((a0+1.3*j/40)*len(wav)/250))
                d=round(3+wav[k]*47)
                x=664+j*6
                line(im,(x,1449-d,x,1449+d),MINT if j/40<pct else (89,114,119),3)
        else: put(im,664,1353,'删去误判','med',38,BRASS)
        tap(im,T,'review',i,727,698,(479,1273))
        tap(im,T,'audition',i,775,757,T(boxat('review')))
    else:
        arr=shot(name)
        put(im,66,527,'核对前','med',30,ASH)
        T1=inset(im,shot('review'),(34,668,840,322),913,572,left=52)
        mark(im,i,T1((427,926)),55,53,779,856)
        put(im,66,987,'核对后','med',30,MINT)
        piece_data=arr if i<814 else shot('clean2')
        T2=inset(im,piece_data,(34,668,840,322),913,1028,left=52)
        if i<849:
            x,y=T2((427,926));circle=(x-22,y-22,x+22,y+22)
            ImageDraw.Draw(im).ellipse(circle,outline=MINT,width=3)
        j=int(name[-1])
        put(im,68,1502,'前两小节删去','med',35,FOG)
        put(im,380,1494,str(j),'num',75,BRASS)
        put(im,453,1502,'个多余的音','med',35,FOG)
    return im
def divide(i):
    im=heading(i,'04   /   拆段')
    name='beforeSplit' if i<877 else 'split' if i<891 else 'head' if i<917 else 'loop'
    arr=shot(name)
    if i<891:
        T=inset(im,arr,(1075,532,670,137),891,525,left=59)
        mark(im,i,T(boxat('beforeSplit')),138,69,851,878)
        tap(im,T,'beforeSplit',i,873,850,(277,593))
        inset(im,arr,(35,664,908,325),946,795,left=40)
        if i>=877:
            inset(im,arr,(665,1018,417,82),736,1290,left=149)
        else:bottom(im,'播放头位置','第 3 小节的第一拍',1309)
    else:
        T=inset(im,arr,(547,1122,590,110),853,532,left=64)
        mark(im,i,T(boxat('head')),90,94,893,924)
        tap(im,T,'head',i,913,890,(523,631))
        inset(im,arr,(32,597,1301,394),1042,808,left=12)
        inset(im,arr,(31,999,596,118),873,1190,left=66)
        put(im,71,1480,'A    00:00.00','label',39,BRASS)
        put(im,480,1480,'B    00:06.67','label',39,BRASS)
        put(im,72,1582,'只循环第 1、2 小节','med',36,WHITE)
    return im
def tempo(i):
    im=heading(i,'04   /   慢练')
    key='loop' if i<964 else 'rates' if i<995 else 'ramp' if i<1032 else 'go'
    arr=shot(key)
    if i<964:
        overview(im,arr,503,1064,8)
        T=inset(im,arr,(1247,1122,437,109),787,1373,left=70)
        mark(im,i,T(boxat('loop')),264,99,939,964)
        tap(im,T,'loop',i,960,936,(184,1429))
    elif i<1032:
        T=inset(im,arr,(1217,667,421,472),737,495,left=119,r=26)
        mark(im,i,T(boxat('rates')),75,72,972,1000)
        tap(im,T,'rates',i,991,962,(601,826))
        mark(im,i,T(boxat('ramp')),126,84,1007,1031)
        tap(im,T,'ramp',i,1028,1000,T(boxat('rates')))
        bottom(im,'每轮加 5 个百分点','75%     →     80%     →     85%',1433)
    else:
        inset(im,arr,(32,604,1324,389),1050,522,left=14)
        T=inset(im,arr,(1340,1128,169,99),350,937,left=65)
        put(im,526,1015,'速度已设好','med',39,BRASS)
        T=inset(im,arr,(565,1124,618,106),896,1302,left=59)
        tap(im,T,'go',i,1066,1032,(173,1093))
        put(im,70,1554,'从 A 点开始','med',37,FOG)
    return im
def export(i):
    im=heading(i,'05   /   导出')
    if i<1618:
        arr=shot('done')
        overview(im,arr,502,1064,8)
        T=inset(im,arr,(1188,1,447,87),853,1361,left=65)
        mark(im,i,T(boxat('done')),98,96,1588,1618)
        tap(im,T,'done',i,1615,1586,(496,1541))
    else:
        arr=shot('export')
        T=inset(im,arr,(530,277,700,678),899,490,left=60,r=30)
        if i>1639:
            g=ImageDraw.Draw(im)
            y=648 if i<1664 else 755
            mark(im,i,(505,y+25),811,96,1641 if i<1664 else 1667,1661 if i<1664 else 1698,.67)
        put(im,68,1463,'另存为工程，还能保留原声','med',39,BRASS)
        put(im,68,1555,'校订谱已按完整编配另行整理','med',33,FOG)
    return im
def closing(i,extended):
    im=guitar(i)
    fade(im,(6,14,20),0,744,.52,0)
    fade(im,(6,14,20),1090,1660,0,.95)
    fade(im,(6,14,20),1660,1920,.95,1)
    header(im,'指弹  /  标准调弦','木吉他练习')
    put(im,58,320,'流行的云','ink',143,PAPER,space=1,shadow=.84)
    seal(im,669,332,73)
    put(im,70,478,'岸部真明  作曲','med',40,WHITE,space=2,shadow=.85)
    if extended:
        put(im,67,1395,'接下来，跟弹全曲','serifbold',78,PAPER,shadow=.90)
        put(im,71,1530,'按编配校订  ·  75 小节  ·  04:10','med',40,BRASS)
        put(im,71,1633,'D 大调    /    标准调弦    /    无变调夹','med',31,FOG)
        for k in range(4):
            u=(i-1700)/25
            dot(im,90+k*57,1734,9,BRASS if u>=k else (76,100,102))
    else:
        put(im,68,1396,'哪两小节最难弹？','serifbold',78,PAPER,shadow=.9)
        put(im,70,1533,'把它们单独留下来练','med',46,BRASS)
        put(im,70,1661,'弦境 Windows 版   ·   木吉他采样编配','med',29,FOG)
        put(im,69,1750,'AI 辅助制作','zh',24,ASH)
    if i>1788:im=Image.blend(im,Image.new('RGB',(W,H),(6,12,16)),.62*ease(1788,1800,i))
    return im
def film(i,extended=False):
    if i<70:return intro(i)
    if i<190:return import_show(i)
    if i<372:return analysis(i)
    if i<450:return result(i)
    if i<650:return practice(i)
    if i<690:return locate(i)
    if i<849:return correction(i)
    if i<938:return divide(i)
    if i<1070:return tempo(i)
    if i<1587:return practice(i)
    if i<1700:return export(i)
    return closing(i,extended)
if __name__=='__main__':
    values=([int(i) for i in sys.argv[1:]] or [0,37,68,92,125,176,211,235,275,322,364,390,440,561,680,716,749,774,789,844,873,885,915,931,953,989,1024,1064,1183,1385,1614,1648,1687,1745])
    render_preview(film,values)
    closing(1751,True).save(P/'proofplus.jpg',quality=97,subsampling=0)