"""A new standard-tuning fingerstyle arrangement of 流れ行く雲 (Masaaki Kishibe).
D major, EADGBE, open strings. Source of the film's *audio input* only.
The desktop program receives a standalone audio file and no annotations.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import *
from collections import Counter,defaultdict
RATE=48000
BPM=72
BAR=240/BPM
STEP=BAR/8
OPEN=(0,64,59,55,50,45,40)
# Symbols specify pitches. The thumb line and inner voices are written
# independently of the tuneful descant. '+' joins two simultaneous notes.
# Lowercase letters on the thumb line are the octave below the treble.
pitches={'d':'40','e':'42','f':'44','g':'30','a':'32','b':'20','c':'22',
         'D':'23','E':'10','F':'12','G':'13','A':'15','B':'17','C':'19','T':'1a',
         'l':'63','m':'50','n':'52','o':'62','s':'60','k':'45','y':'27',
         'r':'25','u':'28','v':'2a','q':'34','i':'37','p':'36','h':'47','w':'67'}
# In the first verse the lower voice enters only on the second beat.
# The first sounding pitch on the top staff always belongs to the melody.
opening=[
('D E b - D - c D','- - l d - a m e','D G A'),
('E D - - c D A -','- - n f - - - c','A Bm'),
('D E b - D - c D','- - l d - g m e','D G A'),
('E F - - F E D -','- - d a - - - a','A D'),
('D E b - D - c D','- - l d - g m e','D G A'),
('E D - - c D A -','- - n f - - - c','A Bm'),
('D E b - D - c D','- - l d - a m e','D G A'),
('E D - - D E D -','- - d a - - d a','A D')]
bridge=[
('D E F - E D b -','- - d a - - l d','D D G'),
('D - c D E D - -','- a m e - - d a','G A D'),
('D E F - E D b -','- - d a - - l d','D D G'),
('A D A - c D - A','- - m e - - m e','G A'),
('E D B D A G - D','c - k - - - l -','A G'),
('A B A G F E D -','- - d a - - n f','G D Bm'),
('c D G - EFE D E D','- - e b - - m e','Bm Em A'),
('c D - - D E D -','- - d a - - d a','A D')]
arch=[
('D A A - A D A -','- - l d b - m e','D G A'),
('c D - - c D - A','- - n f - - n f','A Bm'),
('E D A - A D - T','c - l d b - m -','A G A'),
('C A - - c D - A','- - n f - - n f','A Bm'),
('E D A - A D A -','c - l d b - m e','A G A'),
('c D - - c D - T','- - n f - - h -','A Bm'),
('C A A - E D A -','- - l d b - m e','Bm G A'),
('c D - - D E D -','- - d a - - d a','A D')]
# Extra inner notes change the shade of each return while leaving space
# for melody. Entire chords are reserved for the last arpeggio.
outro=[
('D A - - D E D -','- - d a - - - a','D D'),
('D A - - D E D -','a - d a - - - a','D D'),
('D A F - - - - -','- - d+a+D - - - - -','D D')]
passages=[
 ('初见',opening,0,.87),('风起',bridge,0,.94),('云开',arch,0,1.0),
 ('再现',opening,1,.92),('回旋',bridge,1,.98),('远行',arch,1,1.03),
 ('流转',bridge,2,.93),('向光',arch,2,1.055),('归云',arch,3,.86),
 ('尾声',outro,0,.80)]
# Fingering preferences are checked across sustained notes, not just simultaneous attacks.
normal={'63':2,'62':1,'52':1,'42':2,'44':3,'32':1,'34':3,'22':1,'23':3,'12':2,
        '13':3,'15':4,'17':3,'19':3,'1a':4,'45':1,'47':1,'25':1,'27':3,'28':4,'2a':4,'37':3,'36':2}
def shape(code):
    pos=pitches[code]
    return int(pos[0]),int(pos[1],16),normal.get(pos,0)
def form():
    bars=[]
    for name,part,v,power in passages:
        for i,(top,thumb,harm) in enumerate(part):
            lead=top.split()
            inner=thumb.split()
            assert len(lead)==len(inner)==8
            chords=harm.split()
            if part is opening:
                if v:
                    if i in (0,4):inner[0]='d';inner[5]='g'
                    if i in (2,6):inner[0]='a';inner[5]='d'
                    if i in (1,5):inner[0]='m';inner[4]='f';inner[7]='e'
                    if i in (3,7):inner[0]='m';inner[4]='d';inner[6]='a'
                elif i in (4,6):inner[0]='d'
                if i==7:inner[-1]='-'
            if part is bridge:
                if v and i in (0,2):lead[4]='EFE'
                if v and i==4:lead[4]='ABA'
                if i==3 and v==2:inner[0]='d'
                if v==2 and i in (0,2):inner[0]='d';inner[4]='a'
                if i==1 and v:inner[0]='d';inner[4]='m'
                if i==5:inner[0]='d'
                if i==6 and v==2:inner[0]='n'
                if i==7 and v<2:inner[7]='-'
            if part is arch:
                if v in (1,2):
                    if i==0:inner[0]='d'
                    if i in (1,3):inner[4]='f'
                    if i==4:inner[5]='d'
                    if i==6:inner[4]='g+b'
                    if i==7:inner[4]='a'
                if v==2 and i in (0,4):inner[6]='m+e'
                if i==7 and v in (0,1):inner[-1]='-'
                if i==7 and v==3:inner[-1]='a'
                if v==3 and i in (0,4):inner[4]='g'
                if v==3 and i==3:inner[6]='-'
            if part is outro and i==1:inner[6]='d'
            # On upper-register notes after an open bass the hand is free to move.
            # Quietly alternate the two inner-string voicings on the peaks.
            dynamics=power*(1+.048*math.sin((i+.2)*math.pi/4))*(.91 if part is outro and i==1 else 1)
            bars.append((name,lead,inner,chords,dynamics,i))
    return bars

def build():
    bars=form()
    sections=[];chords=[];events=[]
    assert len(bars)==75
    for j,(name,lead,inner,hs,power,idx) in enumerate(bars):
        if not idx:sections.append(dict(t=round(j*BAR,5),name=name))
        for k,h in zip(({1:[0],2:[0,2],3:[0,2,6]})[len(hs)],hs):
            if not chords or h!=chords[-1]['name']:chords.append(dict(t=round((8*j+k)*STEP,5),name=h,c=1))
        for k,(a,b) in enumerate(zip(lead,inner)):
            trip=len(a)==3
            for u,voice in enumerate(a):
                t=(8*j+k+(u/len(a)))*STEP
                attack='H' if u==1 else 'P' if u==2 else ''
                if voice=='B' and k==1 and idx==5:attack='H'
                notes=[]
                touches=b.split('+') if not u and b!='-' else []
                for code in touches+([voice] if voice!='-' else []):
                    s,f,fn=shape(code)
                    role='melody' if code==voice else 'bass' if code in 'lmonshk' or (s==4 and not f and k in (0,2,6)) else 'inner'
                    if code=='D' and j==74 and k==2:role='inner'
                    notes.append(dict(t=round(t,6),s=s,f=f,finger=fn,role=role,midi=OPEN[s]+f,bar=j,step=k,tech=attack if code==voice else '',power=power,code=code))
                if not notes:continue
                assert len({n['s'] for n in notes})==len(notes),(j,k,notes)
                assert len({n['midi'] for n in notes})==len(notes)
                notes.sort(key=lambda n:-n['s'])
                if j==74 and k==2:attack='↓'
                events.append(dict(t=round(t,6),bar=j,step=k,notes=notes,tech=attack))
    # Re-finger overlapping sustained notes. No barre is assumed. Any preceding
    # open strings can ring while a finger shifts even beyond seventh position.
    active=[]
    for event in events:
        t=event['t'];ns=event['notes']
        for n in ns:
            if n['role']=='melody':duration=STEP*2.95
            elif n['role']=='bass':duration=STEP*4.25
            else:duration=STEP*2.8
            if n['bar']==74 and n['step']==2:duration=len(bars)*BAR-t-.025
            elif n['code'] in ('T','C'):duration=STEP*1.05
            elif n['bar']==74:duration=STEP*1.38
            n['d']=duration
        def stop(n):
            n['d']=min(n['d'],max(.072,t-n['t']-.009))
        active=[p for p in active if p['t']+p['d']>t]
        for p in active:
            if any(n['s']==p['s'] or n['role']==p['role']=='bass' or n['midi']==p['midi'] or
                   (p['role']==n['role']=='melody' and p['midi']>n['midi']+2) or
                   (n['f'] and p['f'] and abs(n['f']-p['f'])>3) for n in ns):
                stop(p)
        active=[p for p in active if p['t']+p['d']>t]
        fretted=[p for p in active if p['f']]
        for n in sorted([p for p in ns if p['f']],key=lambda p:(p['f'],-p['s'])):
            def fit(fing):
                if any(x['finger']==fing for x in fretted):return False
                if fing+sum(1 for other in ns if other['f']>n['f'])>4:return False
                return all((x['finger']-fing)*(x['f']-n['f'])>=0 for x in fretted)
            avail=[k for k in range(1,5) if fit(k)]
            while not avail:
                movable=[x for x in fretted if x['t']<t]
                if not movable:raise RuntimeError((ns,fretted))
                x=min(movable,key=lambda z:(z['role']=='melody',z['t']))
                stop(x);fretted.remove(x)
                avail=[k for k in range(1,5) if fit(k)]
            wish=n['finger']
            if n['code']=='A' and len(fretted)==0:wish=3
            if n['code']=='C':wish=3
            if n['code']=='T':wish=4
            if n['code']=='B' and t>STEP and n['tech']=='H':wish=4
            n['finger']=min(avail,key=lambda a:abs(a-wish))
            fretted.append(n)
        active=[p for p in active if p['t']+p['d']>t]+ns
        assert len(active)<=6
    for e in events:
        for n in e['notes']:
            n['d']=round(min(n['d'],len(bars)*BAR-n['t']-.005),5)
    # A 5h7p5 ornament needs the fifth fret held by a different finger.
    # Free the third finger by assigning the preceding B-string D to finger 2.
    for i,e in enumerate(events):
        if e['tech']=='H' and e['notes'][0]['code']=='B':
            assert events[i-1]['notes'][-1]['code']=='A'
            assert events[i-2]['notes'][-1]['code']=='D'
            events[i-2]['notes'][-1]['finger']=2 if e['bar'] in (13,37,53) else 1
            if e['bar'] in (37,53):
                assert events[i-3]['notes'][0]['code']=='l'
                events[i-3]['notes'][0]['finger']=1
            events[i-1]['notes'][-1]['finger']=3
            e['notes'][0]['finger']=4
            assert events[i+1]['notes'][-1]['code']=='A'
            events[i+1]['notes'][-1]['finger']=3
    return dict(events=events,chords=chords,segments=sections,bars=len(bars),duration=round(len(bars)*BAR,6),key='D',bpm=BPM)
def verify(song):
    last=0;peak=0;notes=[];data=Counter()
    for e in song['events']:
        assert e['t']>=last
        last=e['t']
        notes=[n for n in notes if n['t']+n['d']>last+.0001]+e['notes']
        assert len({n['s'] for n in notes})==len(notes)
        frets=[n['f'] for n in notes if n['f']]
        if frets:assert max(frets)-min(frets)<=3
        assert len({n['finger'] for n in notes if n['f']})==len(frets)
        assert all(0<=n['f']<=10 and .066<n['d']<=6 for n in notes)
        for n in e['notes']:data[(n['s'],n['f'])]+=1
        peak=max(peak,len(notes))
    print('arrangement',song['bars'],'bars',song['duration'],'seconds',len(song['events']),'attacks',sum(data.values()),'notes. Peak polyphony',peak,'positions',sorted(data.items()))
if __name__=='__main__':
    song=build();verify(song);save(P/'performance.json',song)
