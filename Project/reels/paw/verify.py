"""Verify audio/video timing, decoded cut points and the practice pack."""
from pathlib import Path
import sys, json, subprocess, zipfile, io, xml.etree.ElementTree as ET
import av,cv2,numpy as np, soundfile as sf
from scipy.signal import correlate,correlation_lags
sys.path.insert(0,str(Path(__file__).resolve().parent))
from master import INTRO,FLAGS,measure,ffmpeg,sha
from shoot import CUTS,BAR,FPS,f
cv2.setNumThreads(1)

def verify(work,ff,probe):
    dist=work/'delivery'
    movie=next(dist.glob('*.mp4'))
    pkg=next(dist.glob('*.zip'))
    analysis=json.loads(subprocess.check_output([probe,'-v','error','-show_streams','-show_format','-show_chapters',
          '-of','json',movie],creationflags=FLAGS))
    streams=analysis['streams']
    assert len(streams)==2 and not analysis['chapters']
    v,a=streams
    assert v['codec_name']=='h264' and v['pix_fmt']=='yuv420p' and v['avg_frame_rate']=='30/1'
    assert [v['width'],v['height']]==[1080,1920] and a['codec_name']=='aac' and int(a['sample_rate'])==48000
    assert abs(float(a['duration'])-float(v['duration']))<1/FPS and a['channels']==2
    with av.open(str(movie)) as src:
        dts=[[],[]]
        for packet in src.demux():
            if packet.dts is not None:dts[packet.stream.index].append(packet.dts)
        assert all(len(x)>1000 and min(np.diff(x))>0 for x in dts)
    n=INTRO+f(32)
    test=sorted({0,INTRO-1,n-1,*[INTRO+f(a) for a,b,parts in CUTS]})
    montage=[]
    with av.open(str(movie)) as src:
        vstream=src.streams.video[0]
        vstream.codec_context.thread_count=2
        lum=[]
        for frame in src.decode(vstream):
            k=len(lum)
            assert abs(frame.time-k/FPS)<1e-4
            gray=np.frombuffer(frame.planes[0],np.uint8).reshape(-1,frame.planes[0].line_size)[:1920:9,:1080:9]
            assert gray.max()>90 and gray.std()>6,(k,gray.mean(),gray.std())
            lum.append(gray.mean())
            if k in test:
                img=frame.to_ndarray(format='bgr24')
                montage.append(cv2.resize(img,(216,384),interpolation=cv2.INTER_AREA))
    assert len(lum)==n==int(v['nb_frames'])
    while len(montage)%5:montage.append(np.zeros_like(montage[0]))
    cv2.imwrite(str(work/'verified-cuts.jpg'),np.vstack([np.hstack(montage[j:j+5]) for j in range(0,len(montage),5)]))
    # Compare the actual AAC waveform with the sample-accurate master at both cuts and the closing hits.
    decoded=ffmpeg(ff,['-v','error','-xerror','-i',movie,'-vn','-ac','1','-ar','44100','-f','f32le','pipe:1'])
    y=np.frombuffer(decoded.stdout,dtype='float32')
    x,rate=sf.read(work/'reel.wav',always_2d=True)
    x=x.mean(1)
    times=[.3,3.5,4.4,9.,25.,INTRO/FPS+BAR*15,INTRO/FPS+BAR*16,64.9]
    drift=[]
    for t in times:
        m=round(t*rate)
        s=x[m:m+rate]
        a=y[m:m+rate]
        w=correlate(a,s,mode='full',method='fft')
        shift=correlation_lags(len(a),len(s))[w.argmax()]
        drift.append(round(float(shift*1000/rate),3))
        assert abs(shift)<rate*.002 and w.max()/(np.linalg.norm(s)*np.linalg.norm(a))>.97
    levels=measure(ff,movie)
    assert -15.5<=levels['i']<=-13 and levels['tp']<=-1.,levels
    docs=json.loads((work/'score/parts.json').read_text('utf8'))
    with zipfile.ZipFile(pkg) as z:
        assert z.testzip() is None
        for ext in ('.mid','.musicxml','.txt','.mp3','.fretflow'):
            names=[s for s in z.namelist() if s.endswith(ext)]
            assert len(names)==5 or ext=='.txt'
            for name in names:
                if ext=='.musicxml':
                    root=ET.fromstring(z.read(name))
                    assert len(root.findall('.//measure'))==32
                    if '架子鼓' in name:
                        assert len(root.findall('.//unpitched'))==471
                        assert {x.text for x in root.findall('.//midi-channel')}=={'10'}
                if ext=='.fretflow':
                    d=json.loads(zipfile.ZipFile(io.BytesIO(z.read(name))).read('score.json'))
                    assert d['score']==docs[d['instrument']]['doc']['score']
    result={'frames':n,'duration':n/FPS,'DTS_packets':[len(x) for x in dts],'min_luma':round(float(min(lum)),2),
         'sync_error_ms':drift,'loudness':levels,'frame_cuts':test,'sha256':sha(movie),'practice_sha256':sha(pkg)}
    (work/'verification.json').write_text(json.dumps(result,indent=2),'utf8')
    print(json.dumps(result,indent=2))
if __name__=='__main__':verify(Path(sys.argv[1]),sys.argv[2],sys.argv[3])
