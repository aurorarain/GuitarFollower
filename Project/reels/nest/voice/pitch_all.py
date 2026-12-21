import numpy as np, soundfile as sf
D = r'D:\ai_work_space\fretflow_work\abstract\src'
def yin(seg, r, fmin=80, fmax=500):
    n = len(seg); tmax = int(r / fmin); tmin = int(r / fmax)
    d = np.array([np.sum((seg[:n - tmax] - seg[t:n - tmax + t]) ** 2) for t in range(tmax)])
    c = d[1:] * np.arange(1, tmax) / np.maximum(np.cumsum(d[1:]), 1e-12)
    t = tmin + np.argmin(c[tmin - 1:])
    return r / (t + 1), c[t - 1]
for w in ['ji_b', 'chang', 'tiao', 'rap', 'lanqiu', 'music']:
    x, r = sf.read(D + rf'\w_{w}.wav')
    if x.ndim > 1: x = x.mean(1)
    fs = []
    for a in np.arange(0, len(x) / r - .045, .01):
        seg = x[int(a * r):int(a * r) + int(.04 * r)]
        if np.sqrt((seg ** 2).mean()) > .06:
            f, q = yin(seg, r)
            if q < .6: fs.append(f)
    m = 69 + 12 * np.log2(np.array(fs) / 440) if fs else np.array([0])
    print(w, 'dur', round(len(x) / r, 3), 'voiced', len(fs), 'median', round(float(np.median(m)), 2), 'p10/p90', np.round(np.percentile(m, [10, 90]), 2))

