import numpy as np, soundfile as sf
x,r=sf.read(r'D:\ai_work_space\fretflow_work\abstract\src\w_ji_b.wav')
def yin(seg,r,fmin=70,fmax=500):
    n=len(seg);tmax=int(r/fmin);tmin=int(r/fmax)
    d=np.array([np.sum((seg[:n-tmax]-seg[t:n-tmax+t])**2) for t in range(tmax)])
    c=d[1:]*np.arange(1,tmax)/np.maximum(np.cumsum(d[1:]),1e-12)
    t=tmin+np.argmin(c[tmin-1:])
    return r/(t+1)
fs=[]
for a in np.arange(.06,len(x)/r-.06,.02):
    seg=x[int(a*r):int(a*r)+int(.04*r)]
    if np.sqrt((seg**2).mean())>.08: fs.append(yin(seg,r))
fs=np.array(fs);m=69+12*np.log2(fs/440)
print('frames',len(fs),'f0 median',round(float(np.median(fs)),1),'Hz midi',round(float(np.median(m)),2),'range',np.round(np.percentile(m,[10,90]),2))
