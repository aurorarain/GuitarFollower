"""Review the actual release encode. Outputs the contact sheet in the work area."""
from pathlib import Path
import os,sys,json
import cv2
import numpy as np
DIR=Path(__file__).resolve().parent
ROOT=DIR.parents[1]
WORK=Path(os.environ.get('FRETFLOW_WORK','D:/ai_work_space/fretflow_work'))/'production'
FILM=ROOT/'Film'/'弦境 · 从建模到跟弹.mp4'
def verify():
    cap=cv2.VideoCapture(str(FILM))
    assert cap.isOpened() and cap.get(cv2.CAP_PROP_FPS)==30
    assert int(cap.get(cv2.CAP_PROP_FRAME_COUNT))==2700
    showcase=[.83,4.62,10.55,13.86,16.04,18.75,21.72,23.97,26.45,28.19,29.62,31.47,32.99,34.72,38.22,
              41.63,44.64,49.82,51.68,55.13,60.18,64.95,68.17,71.34,74.50,77.66,79.88,81.7,84.02,87.11]
    scenes=[90,252,330,430,508,603,676,748,810,870,1000,1080,2430,2553]
    samples=[round(k*30) for k in showcase];cuts=[v+delta for v in scenes for delta in (-1,0)]
    images={};previous=None;delta=[];lum=[];i=0
    while True:
        ok,x=cap.read()
        if not ok:break
        assert x.shape==(1080,1920,3)
        if i in samples or i in cuts:
            img=cv2.resize(x,(416,234),interpolation=cv2.INTER_AREA)
            cv2.putText(img,str(i),(6,229),cv2.FONT_HERSHEY_SIMPLEX,.36,(190,193,199),1,cv2.LINE_AA)
            images[i]=img
        mini=cv2.resize(x,(144,81),interpolation=cv2.INTER_AREA)
        gray=cv2.cvtColor(mini,cv2.COLOR_BGR2GRAY)
        if previous is not None:delta.append(float(np.mean(cv2.absdiff(previous,gray))))
        previous=gray;lum.append(np.mean(gray));i+=1
    cap.release()
    assert i==2700 and len(images)==len(set(samples+cuts))
    for name,indices,cols in [('review',samples,3),('edits',cuts,4)]:
        grid=np.concatenate([np.concatenate([images[j] for j in indices[r:r+cols]],axis=1) for r in range(0,len(indices),cols)],axis=0)
        cv2.imencode('.jpg',grid,[cv2.IMWRITE_JPEG_QUALITY,95])[1].tofile(WORK/(name+'.jpg'))
    data=dict(frames=i,fps=30,duration=i/30,size=[1920,1080],transfer='BT.709',firstFrameLuma=round(float(lum[0]),3),
              darkestBeforeFade=round(float(min(lum[1:-24])),3),darkFramesOutsideClosingFade=[n for n,v in enumerate(lum[:-24]) if v<6.0],
              cuts=scenes,sampledFrames=samples)
    print(json.dumps(data,ensure_ascii=False));assert not data['darkFramesOutsideClosingFade']
    (WORK/'verification.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':verify()
