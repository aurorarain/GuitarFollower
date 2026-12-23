"""Build the two velocity layers for FretFlow from the CC0 Audizer Big Rusty WAV pack.
Run with the path to big-rusty-wav.zip. The application never downloads samples.
"""
import hashlib, io, subprocess, sys, zipfile
from pathlib import Path
import numpy as np
import soundfile as sf

SOURCE = 'https://audizer.com/sample-packs/big-rusty-wav.zip'
SHA = 'f27eea5295e25bd9ae0bd5895b71514902cd0ba6294f6066951614380705253d'
KIT = {36: ('Kick', .68, .81), 38: ('Snare', .68, .71), 41: ('Tom 18', .92, .58),
       42: ('Closed Hat', .30, .43), 46: ('Open Hat', 1.18, .35), 48: ('Tom 14', .83, .60),
       49: ('Crash', 2.95, .46), 51: ('Ride', 1.82, .49)}

def build(pack, ff):
    assert hashlib.sha256(pack.read_bytes()).hexdigest() == SHA
    app = Path(__file__).resolve().parents[3] / '弦境便携版' / 'FretFlow'
    target = app / 'web/assets/drums'
    target.mkdir(exist_ok=True, parents=True)
    with zipfile.ZipFile(pack) as z:
        license_text = z.read(next(n for n in z.namelist() if n.endswith('/LICENSE.txt')))
        credit = ('FretFlow • Big Rusty Drums (Karoryfer Samples / Audizer)\n' + SOURCE +
                  '\nSHA-256 ' + SHA + '\n8 articulations, 2 layers, trimmed, gain adjusted, tails faded, transcoded to MP3.\n\n')
        (app / 'licenses/Big-Rusty-Drums.txt').write_bytes(credit.encode() + license_text)
        for k, (name, seconds, volume) in KIT.items():
            for layer, suffix in [('medium', '-m'), ('hard', '')]:
                wav = next(n for n in z.namelist() if n.endswith(f' - {name} ({layer}).wav'))
                x, sr = sf.read(io.BytesIO(z.read(wav)), dtype='float32')
                x = x[:round(sr * seconds)]
                fade = round(len(x) * .32)
                x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade)[:, None]) ** 2
                x *= volume / np.max(abs(x))
                out = target / f'{k}{suffix}.mp3'
                subprocess.run([ff, '-hide_banner', '-v', 'error', '-nostdin', '-y',
                                '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', 'pipe:0',
                                '-ar', '44100', '-threads', '1', '-c:a', 'libmp3lame',
                                '-b:a', '160k', '-map_metadata', '-1', out],
                               input=x.tobytes(), check=True, creationflags=0x4000)
    print('Kit:', sum(f.stat().st_size for f in target.glob('*.mp3')), 'bytes')

if __name__ == '__main__':
    build(Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg')
