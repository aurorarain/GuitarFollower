"""Cut the five words. Bounds read from the Whisper word times and the
spectrogram (orig.wav is a cappella for the intro; vocals.wav is the
HTDemucs vocal stem of the song). Three 鸡 candidates for the user to pick."""
import json, numpy as np, soundfile as sf
D = r'D:\ai_work_space\fretflow_work\abstract\src'
orig, r = sf.read(D + r'\orig.wav')
voc, _ = sf.read(D + r'\vocals.wav'); voc = voc.mean(1)
CUTS = {'chang': (orig, 6.20, 6.47), 'tiao': (orig, 6.80, 7.01), 'rap': (orig, 7.12, 7.35), 'lanqiu': (orig, 7.48, 7.89), 'music': (orig, 8.21, 8.58),
        'ji_a': (voc, 37.11, 37.33), 'ji_b': (voc, 37.27, 37.56), 'ji_c': (voc, 32.17, 32.53)}
info = {}
for name, (x, a, b) in CUTS.items():
    clip = x[int(a * r):int(b * r)].copy()
    f = int(.008 * r); clip[:f] *= np.linspace(0, 1, f)
    g = int(.03 * r); clip[-g:] *= np.linspace(1, 0, g)
    clip /= np.abs(clip).max()
    sf.write(D + rf'\w_{name}.wav', clip.astype('float32'), r)
    info[name] = dict(start=a, dur=round(b - a, 3))
json.dump(info, open(D + r'\words.json', 'w'), indent=1)
gap = np.zeros(int(.55 * r))
def seq(names):
    return np.concatenate(sum([[sf.read(D + rf'\w_{n}.wav')[0] * .85, gap] for n in names], []))
sf.write(D + r'\试听-唱跳rap篮球.wav', seq(['chang', 'tiao', 'rap', 'lanqiu', 'music']).astype('float32'), r)
for n in ('ji_a', 'ji_b', 'ji_c'):
    sf.write(D + rf'\试听-鸡-{n[-1].upper()}.wav', seq([n, n]).astype('float32'), r)
print(json.dumps(info))
