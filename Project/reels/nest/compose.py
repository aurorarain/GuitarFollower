"""Cut 弦境扒万物 #01.

Spoken intro: click ji → 鸡, then 唱 / 跳 / rap / 篮球, each click revealing
the next instrument while the previous window shrinks into a numbered
thumbnail at the top. The last window shrinks too, "music" is said, the four
instrument windows split the screen 2×2 and the song starts on the downbeat.
In the song the words only return a few times as accents.

Voice clips: w_*.wav cut by src/cut_words.py from the original
《偶像练习生》 self-introduction (唱 跳 rap 篮球 music) and the vocal stem of
《只因你太美》 (鸡). Writes <work>/弦境扒万物 #01 · ji.mp4.
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import sound
FF = sound.FF
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\abstract\01-ji'))
VOICE = Path(os.environ.get('NEST_VOICE', r'D:\ai_work_space\fretflow_work\abstract\src'))
FONT = r'C:\Windows\Fonts\NotoSansSC-VF.ttf'
LOW = 0x4000
W, H, FPS = 1080, 1920, 30
BPM, BARS = 112, 20
BAR, E8 = 240 / BPM, 30 / BPM
ORDER = ['violin', 'ukulele', 'guitar', 'piano']
VIEWS = ['still'] + ORDER
LABEL = {'still': 'ji', 'violin': '唱', 'ukulele': '跳', 'guitar': 'rap', 'piano': '篮球'}
LAYER = {'still': 1, 'violin': 2, 'ukulele': 3, 'guitar': 4, 'piano': 5}
COLOR = {'still': (236, 233, 225), 'violin': (245, 173, 125), 'ukulele': (143, 227, 196), 'guitar': (243, 204, 141), 'piano': (169, 200, 255)}
WORD = {'ji': 'ji_b', '唱': 'chang', '跳': 'tiao', 'rap': 'rap', '篮球': 'lanqiu', 'music': 'music'}

# ---------------- timeline ----------------
# (time, button pressed, view it is pressed on, view it reveals)
CLICKS = [(0.70, 'ji', 'still', None), (1.45, '唱', 'still', 'violin'), (2.00, '跳', 'violin', 'ukulele'),
          (2.55, 'rap', 'ukulele', 'guitar'), (3.10, '篮球', 'guitar', 'piano')]
TRANS = .3
LAST_SHRINK = 3.62          # after 篮球, the piano window joins the row
MUSIC_AT = 3.95             # "music"
GRID0, GRID_T = 4.0, .4     # thumbnails fly into the 2×2 grid
T0 = 4.40                   # song downbeat
TEND = T0 + BARS * BAR
TOTAL = TEND + 2.7
NFR = round(TOTAL * FPS)
APPEAR = {'still': -1}
LEAVE = {}
for ct, _, on, reveal in CLICKS:
    if reveal:
        APPEAR[reveal] = ct
        LEAVE[on] = ct
LEAVE['piano'] = LAST_SHRINK
def bar_at(i, u=0): return T0 + i * BAR + u * E8
# Words inside the song: 鸡 on the Am downbeats, one 唱跳rap篮球 fill into the chorus.
SONG_WORDS = [(bar_at(0), 'ji', 1.21), (bar_at(4), 'ji', 1.21), (bar_at(11, 4), '唱', 0), (bar_at(11, 5), '跳', 0),
              (bar_at(11, 6), 'rap', 0), (bar_at(11, 7), '篮球', 0), (bar_at(12), 'ji', 1.21), (bar_at(19), 'ji', 1.21)]
INTRO_WORDS = [(ct, b, 0) for ct, b, _, _ in CLICKS] + [(MUSIC_AT, 'music', 0)]

def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def lerp(a, b, k): return tuple(p + (q - p) * k for p, q in zip(a, b))
def font(size, weight='Bold'):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_name(weight)
    except Exception: pass
    return f

# ---------------- layout ----------------
FULL = (0, 0, W, H)
TW = 192; TH = TW * 16 / 9; TY = 22
def slot(i): return (24 + i * (TW + 12), TY, TW, TH)
MAIN = (119, 400, 842, 1496)
GW = (W - 24) // 2; GH = GW * 16 / 9
def cell(i): return (8 + (i % 2) * (GW + 8), 8 + (i // 2) * (GH + 8), GW, GH)

def rects(t):
    out = {}
    for idx, v in enumerate(VIEWS):
        a = APPEAR[v]
        if t < a:
            continue
        main = FULL if v == 'still' else MAIN
        if v != 'still' and t < a + TRANS:
            k = ease((t - a) / TRANS)
            out[v] = (lerp((MAIN[0] + MAIN[2] * .1, MAIN[1] + MAIN[3] * .1, MAIN[2] * .8, MAIN[3] * .8), MAIN, k), k)
            continue
        leave = LEAVE.get(v)
        if leave is None or t < leave:
            out[v] = (main, 1)
        else:
            out[v] = (lerp(main, slot(idx), ease((t - leave) / TRANS)), 1)
    if t >= GRID0:
        k = ease((t - GRID0) / GRID_T)
        for i, v in enumerate(ORDER):
            if v in out:
                out[v] = (lerp(out[v][0], cell(i), k), 1)
        if 'still' in out:
            out['still'] = (out['still'][0], 1 - k)
    return out

# ---------------- frames ----------------
TRACK = {v: json.loads((WORK / v / 'track.json').read_text('utf8')) for v in ORDER}
LAST = {v: max(int(p.stem[1:]) for p in (WORK / v / 'frames').glob('f*.jpg')) for v in ORDER}
STILLS = {'still': Image.open(WORK / 'still.jpg').convert('RGB')}
for v in ORDER:
    STILLS[v] = Image.open(WORK / f'still-{v}.jpg').convert('RGB')
_masks, _shadows = {}, {}
def mask(w, h, r):
    if (w, h, r) not in _masks:
        m = Image.new('L', (w, h), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
        _masks[(w, h, r)] = m
    return _masks[(w, h, r)]
def shadow(w, h, r):
    if (w, h) not in _shadows:
        sh = Image.new('L', (w + 40, h + 40), 0)
        sh.paste(mask(w, h, r), (20, 26))
        _shadows[(w, h)] = sh.filter(ImageFilter.GaussianBlur(14)).point(lambda p: p * .55)
        if len(_shadows) > 64:
            _shadows.pop(next(iter(_shadows)))
    return _shadows[(w, h)]
def view_image(v, t, w, h):
    if v == 'still' or t < T0:
        im = STILLS[v]
    else:
        k = min(LAST[v], max(0, round((t - T0) * FPS)))
        im = Image.open(WORK / v / 'frames' / f'f{k:05}.jpg')
        im.draft('RGB', (w, h)); im = im.convert('RGB')
    return im.resize((w, h), Image.BILINEAR if w < 500 else Image.LANCZOS)

BG = Image.new('RGB', (W, H), (10, 12, 17))
_g = ImageDraw.Draw(BG)
for y in range(0, H, 4):
    c = int(10 + 10 * (1 - abs(y - H * .45) / H))
    _g.rectangle((0, y, W, y + 4), fill=(c, c + 1, c + 6))
BADGE = {s: font(s, 'Black') for s in (22, 30, 44, 60)}
_pops = {}
def pop_font(size):
    size = int(size)
    if size not in _pops: _pops[size] = font(size, 'Black')
    return _pops[size]

def badge(d, v, r):
    x, y, w, h = r; s = w / W
    size = 60 if s > .9 else 44 if s > .6 else 30 if s > .3 else 22
    text = f'{LAYER[v]} · {LABEL[v]}'
    tb = d.textbbox((0, 0), text, font=BADGE[size])
    pw, ph = tb[2] - tb[0] + size * .9, size * 1.45
    bx, by = x + size * .35, y + size * .35
    d.rounded_rectangle((bx, by, bx + pw, by + ph), ph / 2, fill=COLOR[v] + (235,))
    d.text((bx + size * .45, by + ph / 2), text, font=BADGE[size], fill=(24, 18, 12, 255), anchor='lm')

CURSOR = [(0, 0), (0, 46), (12, 35), (21, 56), (29, 52), (20, 32), (36, 32)]
def button_point(btn, view):
    bx, by, bw, bh = TRACK['violin' if view == 'still' else view]['buttons'][btn]
    r = FULL if view == 'still' else MAIN
    s = r[2] / W
    return (r[0] + (bx + bw / 2) * s, r[1] + (by + bh * .62) * s)
def cursor_pos(t):
    prev_t, prev_p = .1, (W * .78, H * .62)
    for ct, btn, on, _ in CLICKS:
        p = button_point(btn, on)
        if t < ct:
            span = min(.45, ct - prev_t)
            return lerp(prev_p, p, ease((t - (ct - span)) / span)) if t > ct - span else prev_p
        prev_t, prev_p = ct + .08, p
    return prev_p

def frame(fi):
    t = fi / FPS
    canvas = BG.copy()
    over = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    rs = rects(t)
    for v in sorted(rs, key=lambda v: (rs[v][0][2] > 600, LAYER[v])):
        (x, y, w, h), a = rs[v]
        if a <= .01 or w < 8:
            continue
        w, h = int(round(w)), int(round(h))
        im = view_image(v, t, w, h)
        radius = int(min(w, h) * .045)
        m = mask(w, h, radius)
        if a < 1:
            m = m.point(lambda p: int(p * a))
        else:
            canvas.paste((0, 0, 0), (int(x) - 20, int(y) - 20), shadow(w, h, radius))
        canvas.paste(im, (int(x), int(y)), m)
        d.rounded_rectangle((x, y, x + w - 1, y + h - 1), radius, outline=COLOR[v] + (int(200 * a),), width=3 if w < 600 else 2)
        if a > .3 and w < 1000:
            badge(d, v, (x, y, w, h))
    # spoken words pop where they are said; in the song they stay small
    for wt, word, _ in INTRO_WORDS + SONG_WORDS:
        dt = t - wt
        if not 0 <= dt < .55:
            continue
        intro = wt < T0
        if intro and word != 'music':
            px, py = cursor_pos(wt)
            rr = 10 + dt * 160
            d.ellipse((px - rr, py - rr, px + rr, py + rr), outline=(255, 255, 255, int(220 * (1 - dt / .55))), width=5)
            jx, jy, base = min(W - 160, max(160, px)), max(170, py - 150), 128
        elif intro:
            jx, jy, base = W / 2, H * .42, 150
        else:
            jx, jy, base = W / 2, H / 2, 84
        s = 1 + .35 * np.sin(min(1, dt / .18) * np.pi) if dt < .18 else 1
        alpha = int(255 * (1 - max(0, dt - .25) / .3))
        f = pop_font(base * s)
        d.text((jx + 5, jy + 6), word, font=f, fill=(0, 0, 0, alpha // 2), anchor='mm')
        d.text((jx, jy), word, font=f, fill=(255, 214, 120, alpha), anchor='mm', stroke_width=6, stroke_fill=(40, 22, 8, alpha))
    if t < 3.5:
        px, py = cursor_pos(t)
        k = .82 if any(0 <= t - c[0] < .12 for c in CLICKS) else 1
        d.polygon([(px + x * k, py + y * k) for x, y in CURSOR], fill=(255, 255, 255, 250), outline=(10, 10, 10, 255), width=3)
    canvas = Image.alpha_composite(canvas.convert('RGBA'), over)
    if t >= TEND + .2:
        canvas = Image.alpha_composite(canvas, end_card(t - TEND - .2))
    return canvas.convert('RGB')

def end_card(dt):
    k = ease(dt / .5)
    im = Image.new('RGBA', (W, H), (8, 9, 13, int(222 * k)))
    d = ImageDraw.Draw(im)
    a = int(255 * k)
    d.text((W / 2, 690), '弦境扒万物', font=font(int(118 * (1 + .25 * max(0, 1 - dt / .35))), 'Black'), fill=(255, 246, 230, a), anchor='mm')
    d.text((W / 2, 830), '#01  ji', font=font(92, 'Black'), fill=(255, 214, 120, a), anchor='mm')
    y = 980
    d.text((W / 2, y), '一声 ji，扒出一首歌', font=font(48, 'Bold'), fill=(232, 230, 224, a), anchor='mm')
    x0 = W / 2 - 330
    for i, v in enumerate(ORDER):
        cx = x0 + i * 220
        d.rounded_rectangle((cx - 90, y + 80, cx + 90, y + 160), 40, fill=COLOR[v] + (a,))
        d.text((cx, y + 120), LABEL[v], font=font(44, 'Black'), fill=(24, 18, 12, a), anchor='mm')
    d.text((W / 2, y + 300), '下一个扒什么？评论区告诉我', font=font(46, 'Bold'), fill=(255, 214, 120, a), anchor='mm')
    d.text((W / 2, H - 150), '原创编曲 · 弦境 FretFlow 实机画面 · AI 辅助制作', font=font(30, 'Regular'), fill=(170, 172, 178, a), anchor='mm')
    d.text((W / 2, H - 105), '人声取自《偶像练习生》自我介绍与《只因你太美》', font=font(26, 'Regular'), fill=(150, 152, 158, a), anchor='mm')
    return im

# ---------------- sound ----------------
RATE = sound.RATE
_clips = {}
def clip(word, shift=0.0):
    key = (word, shift)
    if key not in _clips:
        x, r = sf.read(VOICE / f'w_{WORD[word]}.wav')
        if x.ndim > 1: x = x.mean(1)
        if r != RATE or shift:
            step = r / RATE * 2 ** (shift / 12)
            x = np.interp(np.arange(0, len(x) - 1, step), np.arange(len(x)), x)
        _clips[key] = x
    return _clips[key]

def soundtrack():
    total = int(TOTAL * RATE)
    mix = np.zeros((total, 2))
    gains = {'violin': 1.0, 'ukulele': .78, 'guitar': .72, 'piano': .8}
    for v in ORDER:
        part = sound.render(v, info=TRACK[v], intro=T0, seconds=TOTAL)
        mix[:len(part)] += part[:total] * gains[v]
    mix /= np.abs(mix).max() / .8
    for wt, word, shift in INTRO_WORDS + SONG_WORDS:
        s = clip(word, shift) * (.62 if wt < T0 else .5)
        i0 = int(wt * RATE)
        mix[i0:i0 + len(s)] += s[:total - i0, None]
    fade = int(.6 * RATE)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
    mix /= np.abs(mix).max() / .89
    dest = WORK / 'mix.wav'
    sf.write(dest, mix.astype('float32'), RATE, subtype='FLOAT')
    return dest

def main():
    only = os.environ.get('NEST_PREVIEW')
    if only:
        for fi in (int(x) for x in only.split(',')):
            frame(fi).save(WORK / f'preview-{fi:05}.jpg', quality=88)
        return
    wav = soundtrack()
    print('audio', wav, flush=True)
    silent = WORK / 'silent.mp4'
    enc = subprocess.Popen([str(FF), '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
                            '-vf', 'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium',
                            '-crf', '18', '-threads', '3', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', str(silent)],
                           stdin=subprocess.PIPE, creationflags=LOW)
    for fi in range(NFR):
        enc.stdin.write(frame(fi).tobytes())
        if fi % 150 == 0:
            print('frame', fi, '/', NFR, flush=True)
    enc.stdin.close(); enc.wait()
    master = WORK / '弦境扒万物 #01 · ji.mp4'
    subprocess.run([str(FF), '-nostdin', '-v', 'error', '-y', '-i', str(silent), '-i', str(wav), '-map', '0:v:0', '-map', '1:a:0',
                    '-map_metadata', '-1', '-map_chapters', '-1', '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad',
                    '-t', f'{NFR / FPS:.6f}', '-ac', '2', '-c:a', 'aac', '-b:a', '224k', '-metadata', 'title=弦境扒万物 #01 · ji', '-movflags', '+faststart', str(master)],
                   check=True, creationflags=LOW)
    print('done', master, NFR, 'frames', flush=True)

if __name__ == '__main__':
    main()
