import sys, numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont
from scipy.signal import stft
x, r = sf.read(sys.argv[1]); a, b = float(sys.argv[2]), float(sys.argv[3]); out = sys.argv[4]
if x.ndim > 1: x = x.mean(1)
seg = x[int(a * r):int(b * r)]
f, t, Z = stft(seg, r, nperseg=1024, noverlap=1024 - 220)
S = 20 * np.log10(np.abs(Z) + 1e-6)
band = f < 5000
S = S[band][::-1]
S = np.clip((S - S.max() + 70) / 70, 0, 1)
W = 1800; H = 360
img = Image.fromarray((S * 255).astype('uint8')).resize((W, H))
img = Image.merge('RGB', (img, img.point(lambda p: p * .8), img.point(lambda p: 255 - p * .6)))
env = np.sqrt(np.convolve(seg ** 2, np.ones(441) / 441, 'same'))[::int(r / 100)]
canvas = Image.new('RGB', (W, H + 160), (15, 15, 20)); canvas.paste(img, (0, 0))
d = ImageDraw.Draw(canvas)
e = env / env.max()
pts = [(i * W / len(e), H + 130 - v * 120) for i, v in enumerate(e)]
d.line(pts, fill=(255, 210, 120), width=2)
fnt = ImageFont.truetype(r'C:\Windows\Fonts\NotoSansSC-VF.ttf', 16)
step = .5 if b - a <= 12 else 1
k = 0
while a + k * step <= b:
    x0 = k * step / (b - a) * W
    d.line((x0, 0, x0, H + 140), fill=(90, 90, 110) if (k * step) % 1 else (160, 160, 190), width=1)
    if (k * step) % 1 == 0: d.text((x0 + 3, H + 138), f'{a + k * step:.0f}s', font=fnt, fill=(230, 230, 230))
    k += 1
canvas.save(out, quality=90)
