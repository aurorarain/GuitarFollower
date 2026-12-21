"""弦境 | 暮汐 No. 01. Parametric steel-string concert guitar.
Run with Python 3.10+ and Sculta on Windows. Real dimensions in millimetres.
X points from the nut to the bridge. The top is in XY and +Z faces the player.
"""
from pathlib import Path
from math import cos, sin, pi, sqrt
import subprocess, os, json, struct
DIR=Path(__file__).resolve().parent
ART=DIR.parents[1]/'弦境便携版'/'FretFlow'/'web'/'assets'
SCULTA=os.environ.get('SCULTA_EXE','D:/TestForAI/Sculta/sculta.exe')
palette={
    'mahogany':((.33,.093,.043),.0,.33),'binding':((.82,.57,.28),.31,.28),
    'ebony':((.089,.038,.021),.05,.42),'veneer':((.063,.018,.014),.14,.22),
    'pearl':((.79,.9,.85),.36,.26),'gold':((.98,.65,.22),.87,.23),
    'nut':((.92,.85,.66),.03,.38),'silver':((.75,.77,.83),.86,.21),
    'steel':((.92,.90,.84),.8,.21),'bronze':((.88,.49,.18),.82,.26),
    'black':((.024,.017,.022),.17,.26),'cedar':((.70,.32,.118),.01,.26),
    'rosewood':((.19,.051,.029),.01,.22),'ocean':((.031,.28,.29),.44,.2),
    'spruce':((.76,.50,.23),.03,.4),'inside':((.069,.023,.015),.0,.7)}
spec=['# FretFlow — Evening Tide No. 01  •  642 mm / 22 frets / 6 strings',
      '# X 0 at nut | X 642 at saddle | top faces Z+ | dimensions in mm']
parts={}
group=''
def chapter(name):
    global group
    group=name
    spec.append('\n# '+name)
def part(name,model,mat):
    color,metal,rough=palette[mat]
    if name in parts:raise ValueError(name)
    spec.append(f'{name} = {model} | mat("{mat}",color={color},metallic={metal},roughness={rough})')
    parts[name]={'group':group,'material':mat}
def pts(p):return [tuple(round(float(i),5) for i in item) for item in p]
def plate(name,points,z0,z1,mat,holes=None,smooth=False):
    more='' if holes is None else f',holes={[pts(h) for h in holes]}'
    part(name,f'extrude2d({pts(points)},{z0},{z1}{more})'+(' | smooth(48)' if smooth else ''),mat)
def cyl(name,x,y,z,r,h,mat,steps=48):
    part(name,f'cyl({r},{h},segs={steps},at=({x},{y},{z})) | smooth(55)',mat)
def box(name,p,size,mat,b=.35):
    part(name,'box('+','.join(map(str,size))+',at='+str(p)+')'+(f' | bevel(all,{b},segs=4) | smooth(45)' if b else ''),mat)
def profile(sections):
    return 'loft('+str([(round(z,5),pts(p)) for z,p in sections])+') | smooth(44)'
def fret(i):return 642*(1-2**(-i/12))
def width(x):return 44.5+.0305*x
def ypos(x,s):return (3.5-s)*(7.28+.00642*x)
def line(name,path,r,mat,segs=12):
    part(name,f'tube({pts(path)},r={r},segs={segs}) | smooth(60)',mat)
def arc(x,y,r1,r2,a,b,n):
    return [(x+cos(a+(b-a)*i/n)*r1,y+sin(a+(b-a)*i/n)*r2) for i in range(n+1)]
def circle(x,y,r,n=96):return arc(x,y,r,r,0,2*pi,n)[:-1]
def bezier(a,b,c,d,n):
    return [tuple(a[k]*(1-t)**3+3*b[k]*t*(1-t)**2+3*c[k]*t*t*(1-t)+d[k]*t**3 for k in [0,1]) for t in (j/n for j in range(n+1))]
def rim(name,x,y,z,ro,ri,mat,h=.09,n=144):
    part(name,f'pipe({ro},{ri},{h},segs={n},at=({x},{y},{z})) | smooth(42)',mat)
def surf(name,x,y,r,z,mat,thick=.052):
    # A round moon above a flowing horizontal cut. Inlay is solid pearl.
    top=arc(x,y,r,r,0,pi,28)
    cut=[(x+r*t,y+sin(t*pi)*r*.23) for t in (-1+i/10 for i in range(1,20))]
    plate(name,top+cut,z,z+thick,mat)
    wave=[(x+r*t,y-.34*r+sin(pi*t)*.18*r,z+thick*.6) for t in (-.88+j*.088 for j in range(21))]
    line(name+'wake',wave,.070*r,'gold',8)
    wave=[(x+r*t,y-.68*r+sin(pi*t)*.13*r,z+thick*.6) for t in (-.54+j*.054 for j in range(21))]
    line(name+'echo',wave,.05*r,'pearl',8)
def odyssey():
    chapter('01 Resonator')
    outline=[(352,0)]
    for b,c,d in [((352,86),(385,148),(460,148)),((502,148),(521,120),(565,120)),
                  ((621,120),(629,193),(715,193)),((796,193),(847,129),(847,0))]:
        outline+=bezier(outline[-1],b,c,d,31)[1:]
    outer=outline+[(x,-y) for x,y in reversed(outline[1:-1])]
    def shrink(n):return [(600+(x-600)*(1-n/247),y*(1-n/193)) for x,y in outer]
    plate('back',shrink(1.5),-106,-103.3,'rosewood',smooth=True)
    plate('backTrim',outer,-104.5,-100.8,'binding',[shrink(2.3)],True)
    plate('ribs',outer,-100.8,-12.2,'rosewood',[shrink(2.6)],True)
    plate('innerBack',shrink(2.4),-103.4,-103.1,'inside')
    box('endBlock',(828,0,-56),(30,67,95),'mahogany',4)
    box('neckBlock',(370,0,-56),(32,62,94),'mahogany',3)
    for j,x in enumerate([422,501,607,728,785]):
        box('backBrace'+str(j),(x,0,-97.6),(9,221 if j<3 else 269,11),'mahogany',3)
    for i,sgn in enumerate([-1,1]):
        part('xBrace'+str(i),f'box(357,10.5,14.0,at=(0,0,0)) | bevel(all,3.9,segs=3) | rot(0,0,{sgn*32}) | move(592,{-sgn*42},-15.5)','spruce')
    chapter('02 Soundboard')
    plate('rimBand',outer,-12.2,-5.85,'nut',[shrink(2.4)],True)
    plate('outerDark',shrink(2.25),-9.8,-5.81,'black',[shrink(3.9)],True)
    plate('outerPinstripe',shrink(3.8),-9.8,-5.79,'binding',[shrink(4.82)],True)
    plate('innerDark',shrink(4.73),-9.8,-5.80,'veneer',[shrink(5.7)],True)
    plate('soundboard',shrink(5.6),-8.72,-5.8,'cedar',[circle(526,0,48.5,180)],True)
    box('seam',(772,0,-5.792),(138,.3,.04),'binding',0)
    chapter('03 Marquetry')
    for j,(ro,ri,m) in enumerate([(49.55,48.55,'black'),(50.24,49.58,'binding'),(51.2,50.24,'veneer'),
                                  (54.2,53.4,'veneer'),(64.2,55.45,'ebony'),(56.6,55.94,'gold'),
                                  (63.6,62.97,'gold'),(66.23,65.3,'veneer'),(67.42,66.87,'gold'),(68.32,67.59,'black')]):
        rim('rosette'+str(j),526,0,-5.777,ro,ri,m)
    # Mirror-cut arcs and tide marks. No image textures are required.
    for i in range(48):
        t0=i*pi/24+.008;t1=(i+1)*pi/24-.008;t=(t0+t1)/2
        piece=arc(526,0,62.15,62.15,t0,t1,4)+arc(526,0,57.28,57.28,t1,t0,4)
        plate('tile'+str(i),piece,-5.74,-5.65,'ocean' if i%4 else 'pearl')
        x,y=526+59.66*cos(t),59.66*sin(t)
        if i%4==2:
            cyl('tideDot'+str(i),x,y,-5.618,1.24,.1,'gold',20)
        elif i%4==0:
            line('ray'+str(i),[(526+r*cos(t),r*sin(t),-5.606) for r in [57.5,61.9]],.35,'ebony',8)
    guard=[(489,-65)]
    for b,c,d in [((550,-50),(571,-61),(597,-124)),((607,-147),(580,-155),(554,-136)),
                  ((518,-113),(494,-118),(480,-93)),((476,-84),(480,-69),(489,-65))]:
        guard+=bezier(guard[-1],b,c,d,15)[1:]
    guard=[(x,y*.47-42) for x,y in guard[:-1]]
    plate('pickguard',guard,-5.83,-5.19,'veneer',smooth=True)
    chapter('04 Bridge')
    right=[(626,0),(626,35),(630,41),(631,71),(634,79),(636,80),(655,78),(658,73),
           (656,53),(657,42),(663,29),(666,19),(667,0)]
    bridge=right+[(x,-y) for x,y in reversed(right[1:-1])]
    def inner(s):return [(646+(x-646)*s,y*s) for x,y in bridge]
    part('bridge',profile([(-5.82,bridge),(-3.6,bridge),(-1.7,inner(.967)),(.3,inner(.84)),(.76,inner(.77))]),'ebony')
    part('bridgeSaddle','box(3,73,4,at=(0,0,0)) | bevel(all,.83,segs=5) | smooth(48) | rot(0,0,2.1) | move(642,0,2.72)','nut')
    for s in range(1,7):
        y=ypos(642,s);x=655-y*.036
        cyl('pinSleeve'+str(s),x,y,.84,3.85,1.25,'nut')
        part('pinDome'+str(s),f'sphere(3.27,segs=32) | scale(1,1,.56) | move({x},{y},1.28)','black')
        cyl('pinPearl'+str(s),x,y,3.02,1.36,.15,'pearl',28)
    for side in [-1,1]:
        cyl('endCap'+str(int(side>0)),646,side*50,.3,2.3,.53,'pearl')
    part('strapButton','revolve([(0,0),(5,0),(5,2),(3,3),(3,7),(6,10),(6,11),(0,11)],segs=40) | rot(0,90,0) | move(846.5,0,-55) | smooth(40)','gold')


    chapter('05 Neck')
    sections=[]
    for x,depth in [(-1,17),(5,17.2),(47,17.7),(146,18.3),(228,19.1),(297,21.2),(309,23.8),(321,28),
                    (329,36),(337,58),(340,73),(346,90),(352,94),(361,94)]:
        r=width(x)/2-.22
        cross=[(5.8,-r),(5.8,r)]+[(7.5+(depth-1.7)*sin(j/24*pi),r*cos(j/24*pi)) for j in range(25)]
        sections.append((x,cross))
    part('neck',profile(sections)+' | rot(0,90,0)','mahogany')
    part('heelBadge','box(20,26,2.6,at=(349,0,-99.8)) | bevel(all,.97,segs=4) | smooth(43)','veneer')
    end=469
    for name,z0,z1,edge,mat in [
            ('heel',-5.86,-5,.1,'black'),('trim',-5,-.26,0,'binding'),('board',-4.7,0,.93,'ebony')]:
        a,b=width(0)/2-edge,width(end)/2-edge
        plate(name,[(0,-a),(end,-b),(end,b),(0,a)],z0,z1,mat)
    for i,sign in enumerate([-1,1]):
        line('purfling'+str(i),[(x,sign*(width(x)/2-1.62),0) for x in [0,end]],.134,'binding')
        line('sideLine'+str(i),[(x,sign*(width(x)/2),-3.18) for x in [0,end]],.15,'veneer')
    chapter('06 Headstock')
    shape=[(0,22.25)]
    for b,c,d in [((-16,22.25),(-16,35.4),(-35,35)),((-64,34),(-101,28.5),(-123,32)),
                  ((-143,35.1),(-151,25),(-141,14)),((-133,6),(-150,4),(-154,0))]:
        shape+=bezier(shape[-1],b,c,d,16)[1:]
    outline=shape+[(x,-y) for x,y in reversed(shape[:-1])]
    plate('head',outline,-17,-3,'mahogany',smooth=True)
    plate('crown',outline,-3,-2.2,'binding',smooth=True)
    plate('headtop',[(x*.992,y*.964) for x,y in outline],-2.2,-1,'veneer',smooth=True)
    surf('crest',-110,0,9.2,-.985,'pearl',.2)
    for i in range(2):
        line('rail'+str(i),[(-53,(-1)**i*2,-.845),(-87,(-1)**i*2.8,-.845)],.21,'gold')
    cyl('sunSep',-92,0,-.944,1.17,.22,'pearl')
    cyl('sunLast',-128,0,-.944,1.32,.22,'gold')
    plate('cover',[(-9,-6),(-9,6),(-27,5),(-41,0),(-27,-5)],-.99,-.24,'black')
    for j,(x,y) in enumerate([(-14,-3),(-14,3),(-35,0)]):
        cyl('coverScrew'+str(j),x,y,-.16,.88,.32,'gold',24)
    box('nutBar',(-2.3,0,.28),(4.6,44.8,3.62),'nut',.56)
    chapter('07 Fretwork')
    for i in range(1,23):
        x=round(fret(i),5);b=width(x)
        part(f'fret{i}',f'box(1.69,{b-.75},2.08,at=({x},0,.12)) | bevel(all,.8,segs=7) | smooth(50)','silver')
        if i in [3,5,7,9,12,15,17,19,21]:
            center=(fret(i-1)+x)*.5
            places=[0] if i!=12 else [-ypos(center,2)/1.5,ypos(center,2)/1.5]
            for j,y in enumerate(places):
                size=3.03 if i<12 else 2.69
                surf(f'moon{i}a{j}',center,y,size,.025,'pearl' if i%4!=1 else 'binding')
                cyl(f'halo{i}a{j}',center+size*1.66,y+.2,.023,.51,.075,'pearl')
                cyl(f'dot{i}a{j}',center-size*1.66,y+.2,.023,.51,.075,'gold')
            part('marker'+str(i),f'cyl(.83,.68,axis=y,at=({center},{-.5*width(center)+.18},-1.78)) | smooth(45)','pearl')
    chapter('08 Tuning machines')
    for s in range(1,7):
        side=1 if s<4 else -1
        rank=min(s,7-s)-1
        x=-33-36*rank
        y=(22.75-2.05*rank)*side
        for tag,z,r,h,mat in [('washer',-.69,6.75,1.32,'black'),('base',-.19,6.44,1.46,'gold'),
                              ('inset',.44,5.41,.83,'black'),('ring',.94,4.83,1.23,'gold'),
                              ('collar',1.72,3.65,1.19,'silver'),('cap',3.74,2.73,3.48,'gold'),
                              ('screw',5.48,1.55,.46,'silver'),('gearDisk',-18.6,8.1,4.3,'gold'),
                              ('coverDisk',-20.9,7.5,1.,'black'),('gearCap',-21.3,5.8,.92,'gold')]:
            cyl(tag+str(s),x,y,z,r,h,mat)
        part(f'bolt{s}',f'box(2.41,.42,.21,at=({x},{y},5.78))','black')
        part(f'peg{s}',f'cyl(2.35,28,axis=y,at=({x},{y+side*14},-18.3)) | smooth(45)','gold')
        part(f'retainer{s}',f'cyl(3.6,3.4,axis=y,at=({x},{y+side*20},-18.3)) | smooth(55)','gold')
        part(f'spacer{s}',f'cyl(3.7,1.5,axis=y,at=({x},{y+side*22.4},-18.3)) | smooth(55)','black')
        box(f'tuner{s}',(x,y+side*27.7,-18.3),(17.7,9.1,11.5),'veneer',4.05)
        box(f'tunerBand{s}',(x,y+side*27.76,-18.3),(17.86,1,11.62),'gold',.44)
        part(f'pegHead{s}',f'cyl(2.23,1.8,axis=y,at=({x},{y+side*32.35},-18.3)) | smooth(45)','gold')
    chapter('09 Strings')
    for s in range(1,7):
        side=1 if s<4 else -1;rank=min(s,7-s)-1
        x=-33-36*rank;y=(22.75-2.05*rank)*side
        r=[.163,.211,.296,.401,.51,.64][s-1]
        metal='steel' if s<=2 else 'bronze'
        end=642-ypos(642,s)*.036
        path=[]
        for i in range(141):
            t=i/140;pos=-4.4+t*(end+4.4)
            path.append((pos,ypos(pos,s),2.04+r+t*2.66))
        line(f'string{s}',path,r,metal,14)
        line(f'tail{s}',[path[-1],(end+12,ypos(642,s),1.52)],r,metal)
        line(f'lead{s}',[(x-1,y-2.72*side,3.4),path[0]],r,metal)
        for j in range(2):
            part(f'coil{s}turn{j}',f'torus(2.93,{r*.73},segs=44,rings=8) | smooth(70) | move({x},{y},{3.2+j*r*1.69})',metal)
if __name__=='__main__':
    odyssey()
    src=DIR/'midnight.sculta'
    src.write_text('\n'.join(spec)+'\n',encoding='utf8')
    target=ART/'midnight.glb'
    subprocess.run([SCULTA,'eval','--scene','--strict','--out',str(target),str(src)],check=True,stdout=subprocess.DEVNULL)
    with target.open('rb') as f:
        f.seek(12);n,k=struct.unpack('<II',f.read(8));data=json.loads(f.read(n))
    assert set(n['name'] for n in data['nodes'])==set(parts)
    print('Sculta •',len(data['nodes']),'solids •',sum(data['accessors'][p['indices']]['count']//3 for m in data['meshes'] for p in m['primitives']),'triangles')
    (DIR/'parts.json').write_text(json.dumps(parts,indent=1),encoding='utf8')

