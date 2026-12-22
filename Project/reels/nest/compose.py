"""Cut 弦境扒万物 #01 · ji with the original song 《第一声》 (firstsong.py).

0–2.6 s  the 《偶像练习生》 bow and "全民制作人们大家好", silent, at high transparency.
then     click ji → 鸡, 唱 / 跳 / rap / 篮球 on the beat, each revealing the next instrument;
         "music", the four windows fly into a 2×2 grid and the song starts.
song     karaoke lyrics on a translucent panel over the grid seam, the five original
         words pop and flash their instrument, chorus beats pulse the borders,
         section chips, the "music" break and the final-chorus flash; end card.
Env: FRETFLOW_REEL_WORK, NEST_VOICE, NEST_PREVIEW=frame list, NEST_AUDIO=1 (audio only).
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent)); sys.path.insert(0, str(HERE))
import sound
import firstsong as SONGDEF
FF = sound.FF
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\abstract\01-ji'))
VOICE = Path(os.environ.get('NEST_VOICE', r'D:\ai_work_space\fretflow_work\abstract\src'))
BOW = VOICE / 'bow'
FONT = r'C:\Windows\Fonts\NotoSansSC-VF.ttf'
LOW = 0x4000
W, H, FPS = 1080, 1920, 30
BPM = SONGDEF.BPM
BAR, E8 = SONGDEF.BAR, SONGDEF.E8
ORDER = ['violin', 'ukulele', 'guitar', 'piano']
VIEWS = ['still'] + ORDER
LABEL = {'still': 'ji', 'violin': '唱', 'ukulele': '跳', 'guitar': 'rap', 'piano': '篮球'}
LAYER = {'still': 1, 'violin': 2, 'ukulele': 3, 'guitar': 4, 'piano': 5}
COLOR = {'still': (236, 233, 225), 'violin': (245, 173, 125), 'ukulele': (143, 227, 196), 'guitar': (243, 204, 141), 'piano': (169, 200, 255)}
WORD = {'ji': 'ji_b', '鸡': 'ji_b', '唱': 'chang', '跳': 'tiao', 'rap': 'rap', '篮球': 'lanqiu', 'music': 'music'}
CELL_OF = {'唱': [0], '跳': [1], 'rap': [2], '篮球': [3], '鸡': [0, 1, 2, 3], 'music': [0, 1, 2, 3]}

# ---------------- timeline ----------------
BOW_END = 2.6
BEAT = 60 / BPM
B0 = 2.7
def beat(b): return B0 + b * BEAT
CLICKS = [(beat(0), 'ji', 'still', None), (beat(2), '唱', 'still', 'violin'), (beat(3), '跳', 'violin', 'ukulele'),
          (beat(4), 'rap', 'ukulele', 'guitar'), (beat(5), '篮球', 'guitar', 'piano')]
TRANS = .3
LAST_SHRINK = beat(5.75)
MUSIC_AT = beat(6)
GRID0, GRID_T = beat(6.3), .45
T0 = beat(8)                                   # song time 0
LYR = json.loads((WORK / 'song' / 'lyrics.json').read_text('utf8'))
SONG_SEC = sf.info(str(WORK / 'song' / 'song.wav')).duration
TOTAL = T0 + SONG_SEC + .2
NFR = round(TOTAL * FPS)
END_AT = T0 + SONGDEF.BARS * BAR - 3.6         # end card over the last ringing chord
APPEAR = {'still': -1}
LEAVE = {}
for ct, _, on, reveal in CLICKS:
    if reveal:
        APPEAR[reveal] = ct; LEAVE[on] = ct
LEAVE['piano'] = LAST_SHRINK
INTRO_WORDS = [(ct, b) for ct, b, _, _ in CLICKS] + [(MUSIC_AT, 'music')]
SONG_WORDS = [(T0 + t, w) for w, t, _ in LYR['words']]
LINES = [dict(l, t0=l['t0'] + T0, t1=l['t1'] + T0, chars=[(h, a + T0, b + T0) for h, a, b in l['chars']],
              word=(l['word'][0], l['word'][1] + T0) if l['word'] else None) for l in LYR['lines']]
SECTIONS = [(n, s + T0) for n, s in LYR['sections']]
def section_at(t):
    cur = None
    for n, s in SECTIONS:
        if t >= s: cur = (n, s)
    return cur
CHORUS = [(s, s + n * BAR) for name, s0, n, k in SONGDEF.SECTIONS if k in ('chorus', 'final') for s in [T0 + s0 * BAR]]
FINAL_AT = T0 + 56 * BAR
MUSIC_SONG = next(t for t, w in SONG_WORDS if w == 'music')

def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def lerp(a, b, k): return tuple(p + (q - p) * k for p, q in zip(a, b))
_fonts = {}
def font(size, weight='Bold'):
    key = (int(size), weight)
    if key not in _fonts:
        f = ImageFont.truetype(FONT, int(size))
        try: f.set_variation_by_name(weight)
        except Exception: pass
        _fonts[key] = f
    return _fonts[key]

# ---------------- layout ----------------
FULL = (0, 0, W, H)
TW = 192; TH = TW * 16 / 9; TY = 22
def slot(i): return (24 + i * (TW + 12), TY, TW, TH)
MAIN = (119, 400, 842, 1496)
GW = (W - 24) // 2; GH = GW * 16 / 9
def cell(i): return (8 + (i % 2) * (GW + 8), 8 + (i // 2) * (GH + 8), GW, GH)
SEAM = int(8 + GH + 4)

def rects(t):
    out = {}
    for idx, v in enumerate(VIEWS):
        a = APPEAR[v]
        if t < a: continue
        main = FULL if v == 'still' else MAIN
        if v != 'still' and t < a + TRANS:
            k = ease((t - a) / TRANS)
            out[v] = (lerp((MAIN[0] + MAIN[2] * .1, MAIN[1] + MAIN[3] * .1, MAIN[2] * .8, MAIN[3] * .8), MAIN, k), k)
            continue
        leave = LEAVE.get(v)
        out[v] = (main, 1) if leave is None or t < leave else (lerp(main, slot(idx), ease((t - leave) / TRANS)), 1)
    if t >= GRID0:
        k = ease((t - GRID0) / GRID_T)
        for i, v in enumerate(ORDER):
            if v in out: out[v] = (lerp(out[v][0], cell(i), k), 1)
        if 'still' in out: out['still'] = (out['still'][0], 1 - k)
    return out

# ---------------- frames ----------------
TRACK = {v: json.loads((WORK / v / 'track.json').read_text('utf8')) for v in ORDER}
LAST = {v: max(int(p.stem[1:]) for p in (WORK / v / 'frames').glob('f*.jpg')) for v in ORDER}
STILLS = {'still': Image.open(WORK / 'still.jpg').convert('RGB')}
for v in ORDER: STILLS[v] = Image.open(WORK / f'still-{v}.jpg').convert('RGB')
BOWS = sorted(BOW.glob('b*.jpg'))
_masks, _shadows = {}, {}
def mask(w, h, r):
    if (w, h, r) not in _masks:
        m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255); _masks[(w, h, r)] = m
        if len(_masks) > 200: _masks.pop(next(iter(_masks)))
    return _masks[(w, h, r)]
def shadow(w, h, r):
    if (w, h) not in _shadows:
        sh = Image.new('L', (w + 40, h + 40), 0); sh.paste(mask(w, h, r), (20, 26))
        _shadows[(w, h)] = sh.filter(ImageFilter.GaussianBlur(14)).point(lambda p: p * .55)
        if len(_shadows) > 64: _shadows.pop(next(iter(_shadows)))
    return _shadows[(w, h)]
def view_image(v, t, w, h):
    if v == 'still' or t < T0:
        im = STILLS[v]
    else:
        k = min(LAST[v], max(0, round((t - T0) * FPS)))
        im = Image.open(WORK / v / 'frames' / f'f{k:05}.jpg'); im.draft('RGB', (w, h)); im = im.convert('RGB')
    return im.resize((w, h), Image.BILINEAR if w < 500 else Image.LANCZOS)

BG = Image.new('RGB', (W, H), (10, 12, 17))
_g = ImageDraw.Draw(BG)
for y in range(0, H, 4):
    c = int(10 + 10 * (1 - abs(y - H * .45) / H)); _g.rectangle((0, y, W, y + 4), fill=(c, c + 1, c + 6))
VIGNETTE = Image.new('L', (W, 1030), 0)
_v = ImageDraw.Draw(VIGNETTE); _v.ellipse((-120, -60, W + 120, 1090), fill=255)
VIGNETTE = VIGNETTE.filter(ImageFilter.GaussianBlur(90))

def badge(d, v, r):
    x, y, w, h = r; s = w / W
    size = 60 if s > .9 else 44 if s > .6 else 30 if s > .3 else 22
    text = f'{LAYER[v]} · {LABEL[v]}'
    f = font(size, 'Black'); tb = d.textbbox((0, 0), text, font=f)
    pw, ph = tb[2] - tb[0] + size * .9, size * 1.45
    bx, by = x + size * .35, y + size * .35
    d.rounded_rectangle((bx, by, bx + pw, by + ph), ph / 2, fill=COLOR[v] + (235,))
    d.text((bx + size * .45, by + ph / 2), text, font=f, fill=(24, 18, 12, 255), anchor='lm')

CURSOR = [(0, 0), (0, 46), (12, 35), (21, 56), (29, 52), (20, 32), (36, 32)]
def button_point(btn, view):
    bx, by, bw, bh = TRACK['violin' if view == 'still' else view]['buttons'][btn]
    r = FULL if view == 'still' else MAIN; s = r[2] / W
    return (r[0] + (bx + bw / 2) * s, r[1] + (by + bh * .62) * s)
def cursor_pos(t):
    prev_t, prev_p = BOW_END - .4, (W * .78, H * .62)
    for ct, btn, on, _ in CLICKS:
        p = button_point(btn, on)
        if t < ct:
            span = min(.45, ct - prev_t)
            return lerp(prev_p, p, ease((t - (ct - span)) / span)) if t > ct - span else prev_p
        prev_t, prev_p = ct + .08, p
    return prev_p

def pop(d, word, dt, x, y, base):
    s = 1 + .35 * np.sin(min(1, dt / .18) * np.pi) if dt < .18 else 1
    alpha = int(255 * (1 - max(0, dt - .35) / .3))
    if alpha <= 0: return
    f = font(base * s, 'Black')
    d.text((x + 5, y + 6), word, font=f, fill=(0, 0, 0, alpha // 2), anchor='mm')
    d.text((x, y), word, font=f, fill=(255, 214, 120, alpha), anchor='mm', stroke_width=7, stroke_fill=(40, 22, 8, alpha))

# ---------------- lyrics ----------------
GOLD, WHITE, ORANGE = (255, 214, 120), (246, 244, 238), (255, 150, 90)
_line_cache = {}
def line_image(i, size):
    """(white, gold, char spans) of lyric line i at a font size; the word clip is a chip at the end."""
    key = (i, size)
    if key in _line_cache: return _line_cache[key]
    ln = LINES[i]; f = font(size, 'Black')
    text = ''.join(c[0] for c in ln['chars'])
    chip = f'  {ln["word"][0]}' if ln['word'] else ''
    tw = int(f.getlength(text + chip)) + 24; th = int(size * 1.5)
    ims = []
    for col in (WHITE, GOLD):
        im = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.text((12, th / 2), text, font=f, fill=col + (255,), anchor='lm', stroke_width=max(2, size // 14), stroke_fill=(12, 10, 8, 230))
        if chip:
            d.text((12 + f.getlength(text), th / 2), chip, font=f, fill=ORANGE + (255,), anchor='lm', stroke_width=max(2, size // 14), stroke_fill=(12, 10, 8, 230))
        ims.append(im)
    spans, x = [], 12
    for h, a, b in ln['chars']:
        wch = f.getlength(h); spans.append((x, x + wch, a, b)); x += wch
    if chip:
        cw = f.getlength(chip); wt = ln['word'][1]; spans.append((x, x + cw, wt, wt + .25))
    _line_cache[key] = (ims[0], ims[1], spans)
    if len(_line_cache) > 40: _line_cache.pop(next(iter(_line_cache)))
    return _line_cache[key]

def wipe_x(spans, t):
    x = spans[0][0]
    for a, b, t0, t1 in spans:
        if t >= t1: x = b
        elif t > t0: return a + (b - a) * (t - t0) / max(.05, t1 - t0)
        else: return x
    return x

def paste_alpha(canvas, im, x, y, alpha):
    if alpha < 1:
        a = im.getchannel('A').point(lambda p: int(p * alpha)); im = im.copy(); im.putalpha(a)
    canvas.alpha_composite(im, (int(x), int(y)))

def lyrics(canvas, t):
    if t < T0 - .2 or t > END_AT + .5: return
    cur = max([i for i, l in enumerate(LINES) if l['t0'] - .45 <= t] or [-1])
    nxt = cur + 1 if cur + 1 < len(LINES) else None
    # panel visibility: hidden in long instrumental gaps
    vis = 1.0
    if cur >= 0:
        idle = t - LINES[cur]['t1'] - 1.6
        lead = (LINES[nxt]['t0'] - .45 - t) if nxt is not None else 9
        if idle > 0 and lead > 1.2: vis = max(0, 1 - idle / .4)
        if idle > 0 and lead <= 1.2: vis = 1.0
    title = t < T0 + 7.6 and cur < 0
    if title: vis = ease((t - T0 + .2) / .5)
    if vis <= .01: return
    py0, py1 = SEAM - 128, SEAM + 128
    panel = Image.new('RGBA', (W - 40, py1 - py0), (0, 0, 0, 0))
    ImageDraw.Draw(panel).rounded_rectangle((0, 0, W - 41, py1 - py0 - 1), 34, fill=(9, 10, 16, int(150 * vis)), outline=(255, 255, 255, int(40 * vis)), width=2)
    canvas.alpha_composite(panel, (20, py0))
    d = ImageDraw.Draw(canvas)
    if title:
        a = int(255 * vis)
        d.text((W / 2, SEAM - 30), '《第一声》', font=font(76, 'Black'), fill=GOLD + (a,), anchor='mm', stroke_width=4, stroke_fill=(20, 12, 6, a))
        d.text((W / 2, SEAM + 52), '原创歌曲 · 弦境扒万物 #01 · 歌声 CHiAKi', font=font(32, 'Bold'), fill=(230, 228, 222, int(a * .9)), anchor='mm')
        return
    if cur < 0: return
    k = ease((t - (LINES[cur]['t0'] - .45)) / .32)        # scroll-in of the current line
    shift = (1 - k) * 74
    rows = [(cur - 1, SEAM - 82 + shift - 40 * (1 - k), 36, .42), (cur, SEAM + shift, 58, 1.0), (nxt, SEAM + 80 + shift, 36, .62)]
    for i, y, size, a in rows:
        if i is None or i < 0: continue
        white, gold, spans = line_image(i, size)
        if white.width > W - 80:
            sc = (W - 80) / white.width
            white, gold = white.resize((int(white.width * sc), int(white.height * sc)), Image.LANCZOS), gold.resize((int(gold.width * sc), int(gold.height * sc)), Image.LANCZOS)
            spans = [(p * sc, q * sc, u, v) for p, q, u, v in spans]
        x = (W - white.width) / 2; yy = y - white.height / 2
        alpha = a * vis * (1 if i != cur else .55 + .45 * k)
        if i < cur:
            paste_alpha(canvas, gold, x, yy, alpha * (1 - .4 * k))
        else:
            paste_alpha(canvas, white, x, yy, alpha)
            if i == cur:
                wx = int(wipe_x(spans, t))
                if wx > 0:
                    paste_alpha(canvas, gold.crop((0, 0, wx, gold.height)), x, yy, alpha)

# ---------------- frame ----------------
def frame(fi):
    t = fi / FPS
    canvas = BG.copy()
    over = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    rs = rects(t)
    grid = t >= GRID0
    # word flashes and chorus pulses on the grid
    flash = [0.0] * 4
    if grid:
        for wt, w in SONG_WORDS + [(MUSIC_AT, 'music')]:
            dt = t - wt
            if 0 <= dt < .6:
                for c in CELL_OF.get(w, []): flash[c] = max(flash[c], 1 - dt / .6)
    pulse = 0.0
    for a, b in CHORUS:
        if a <= t < b:
            ph = ((t - a) % (2 * BEAT)); pulse = np.exp(-ph / .16)
    punch = 1.0
    if 0 <= t - FINAL_AT < .5: punch = 1 + .045 * (1 - ease((t - FINAL_AT) / .5))
    for v in sorted(rs, key=lambda v: (rs[v][0][2] > 600, LAYER[v])):
        (x, y, w, h), a = rs[v]
        if a <= .01 or w < 8: continue
        ci = ORDER.index(v) if v in ORDER else -1
        if grid and ci >= 0:
            bump = 1 + .035 * ease(flash[ci] * 1.4) if flash[ci] else 1
            sc = bump * punch
            if sc != 1:
                cx, cy = x + w / 2, y + h / 2
                if punch != 1: cx, cy = W / 2 + (cx - W / 2) * punch, H / 2 + (cy - H / 2) * punch
                w, h = w * bump, h * bump; x, y = cx - w / 2, cy - h / 2
        w, h = int(round(w)), int(round(h))
        im = view_image(v, t, w, h)
        radius = int(min(w, h) * .045)
        m = mask(w, h, radius)
        if a < 1: m = m.point(lambda p: int(p * a))
        else: canvas.paste((0, 0, 0), (int(x) - 20, int(y) - 20), shadow(w, h, radius))
        canvas.paste(im, (int(x), int(y)), m)
        glow = flash[ci] if ci >= 0 else 0
        width = 3 if w < 600 else 2
        alpha = int(200 * a)
        if grid and ci >= 0:
            width = int(3 + 6 * glow + 2 * pulse); alpha = int(min(255, 150 + 105 * max(glow, pulse * .8)))
        d.rounded_rectangle((x, y, x + w - 1, y + h - 1), radius, outline=COLOR[v] + (alpha,), width=width)
        if a > .3 and w < 1000: badge(d, v, (x, y, w, h))
    canvas = canvas.convert('RGBA')
    # the bow, silent and translucent, before the first click
    if t < BOW_END + .35 and BOWS:
        k = min(len(BOWS) - 1, int(t * FPS))
        b = Image.open(BOWS[k]).convert('RGB')
        fade = min(ease(t / .35), 1 - ease((t - BOW_END + .05) / .4))
        al = VIGNETTE.point(lambda p: int(p * .36 * fade))
        canvas.paste(b, (0, 300), al)
        if 1.15 <= t < BOW_END + .3:
            ta = int(235 * min(ease((t - 1.15) / .25), 1 - ease((t - BOW_END) / .3)))
            dd = ImageDraw.Draw(canvas)
            dd.text((W / 2, 1420), '全民制作人们，大家好', font=font(64, 'Black'), fill=(255, 246, 230, ta), anchor='mm', stroke_width=5, stroke_fill=(20, 14, 8, ta))
    # the "music" break before the last chorus: dim, then a flash on the downbeat
    if MUSIC_SONG - .05 <= t < FINAL_AT:
        canvas.alpha_composite(Image.new('RGBA', (W, H), (0, 0, 0, int(120 * ease((t - MUSIC_SONG + .05) / .15)))))
    if 0 <= t - FINAL_AT < .45:
        canvas.alpha_composite(Image.new('RGBA', (W, H), (255, 244, 220, int(150 * (1 - (t - FINAL_AT) / .45)))))
    canvas.alpha_composite(over)
    d = ImageDraw.Draw(canvas)
    # section chip
    sec = section_at(t)
    if sec and t >= T0 and t - sec[1] < 2.4 and sec[0] != '前奏':
        k = ease((t - sec[1]) / .3) * (1 - ease((t - sec[1] - 2.0) / .4))
        f = font(34, 'Black'); tw = f.getlength(sec[0])
        y = SEAM - 128 - 58 + (1 - k) * 20
        d.rounded_rectangle((W / 2 - tw / 2 - 26, y - 26, W / 2 + tw / 2 + 26, y + 26), 26, fill=(255, 214, 120, int(225 * k)))
        d.text((W / 2, y), sec[0], font=f, fill=(30, 20, 10, int(255 * k)), anchor='mm')
    lyrics(canvas, t)
    d = ImageDraw.Draw(canvas)
    # spoken words
    for wt, word in INTRO_WORDS:
        dt = t - wt
        if not 0 <= dt < .65: continue
        if word != 'music':
            px, py = cursor_pos(wt); rr = 10 + dt * 160
            d.ellipse((px - rr, py - rr, px + rr, py + rr), outline=(255, 255, 255, int(220 * max(0, 1 - dt / .55))), width=5)
            pop(d, word, dt, min(W - 160, max(160, px)), max(170, py - 150), 128)
        else:
            pop(d, word, dt, W / 2, H * .42, 150)
    for wt, word in SONG_WORDS:
        dt = t - wt
        if 0 <= dt < .65:
            cs = CELL_OF[word]
            if len(cs) == 1:
                x, y, w, h = cell(cs[0]); pop(d, word, dt, x + w / 2, y + h * (.32 if cs[0] < 2 else .62), 132)
            else:
                pop(d, word, dt, W / 2, SEAM - 250, 170)
    if BOW_END - .4 < t < LAST_SHRINK:
        px, py = cursor_pos(t)
        k = .82 if any(0 <= t - c[0] < .12 for c in CLICKS) else 1
        d.polygon([(px + x * k, py + y * k) for x, y in CURSOR], fill=(255, 255, 255, 250), outline=(10, 10, 10, 255), width=3)
    if t >= END_AT: canvas = Image.alpha_composite(canvas, end_card(t - END_AT))
    return canvas.convert('RGB')

def end_card(dt):
    k = ease(dt / .6)
    im = Image.new('RGBA', (W, H), (8, 9, 13, int(226 * k)))
    d = ImageDraw.Draw(im); a = int(255 * k)
    d.text((W / 2, 640), '弦境扒万物', font=font(int(118 * (1 + .2 * max(0, 1 - dt / .4))), 'Black'), fill=(255, 246, 230, a), anchor='mm')
    d.text((W / 2, 780), '#01  ji', font=font(92, 'Black'), fill=GOLD + (a,), anchor='mm')
    d.text((W / 2, 900), '一声 ji，扒出一首《第一声》', font=font(48, 'Bold'), fill=(232, 230, 224, a), anchor='mm')
    y = 1000; x0 = W / 2 - 330
    for i, v in enumerate(ORDER):
        cx = x0 + i * 220
        d.rounded_rectangle((cx - 90, y, cx + 90, y + 80), 40, fill=COLOR[v] + (a,))
        d.text((cx, y + 40), LABEL[v], font=font(44, 'Black'), fill=(24, 18, 12, a), anchor='mm')
    d.text((W / 2, y + 220), '下一个扒什么？评论区告诉我', font=font(46, 'Bold'), fill=GOLD + (a,), anchor='mm')
    small = [('原创词曲编配 · 弦境 FretFlow 实机画面 · AI 辅助制作', 30, (170, 172, 178)),
             ('歌声：CHiAKi（DiffSinger）', 30, (170, 172, 178))]
    for j, (s, size, col) in enumerate(small):
        d.text((W / 2, H - 180 + j * 48), s, font=font(size, 'Regular'), fill=col + (a,), anchor='mm')
    return im

# ---------------- sound ----------------
RATE = sound.RATE
def clip(word, shift=0.0):
    x, r = sf.read(VOICE / f'w_{WORD[word]}.wav')
    if x.ndim > 1: x = x.mean(1)
    step = r / RATE * 2 ** (shift / 12)
    return np.interp(np.arange(0, len(x) - 1, step), np.arange(len(x)), x)

def note(t, d, v, k):
    return {'t': round(t, 4), 'tech': '', 'notes': [{'k': k, 'd': round(d, 4), 'v': v}]}
def intro_bed():
    """G minor: each click starts its instrument quietly on the beat grid; a stop on beat 7."""
    stop = beat(7)
    def held(b): return stop - beat(b) - .05
    bed = {v: [] for v in ORDER}
    bed['piano'] += [note(.45, 2.0, .3, 43), note(.45, 2.0, .2, 55), note(.47, 1.9, .16, 58), note(.49, 1.9, .14, 62)]   # as he stands up
    bed['piano'] += [note(beat(0), held(0), .38, 43), note(beat(0), held(0), .26, 55)]
    bed['violin'] += [note(beat(2), 3 * BEAT, .55, 67), note(beat(5), held(5), .6, 74)]
    for b in (3, 4, 5, 6):
        for j, k in enumerate((67, 62, 70, 67)):
            bed['ukulele'].append(note(beat(b) + j * .008, .42, .5 if b > 3 else .6, k))
    for b in (4, 4.5, 5, 5.5, 6, 6.5):
        bed['guitar'].append(note(beat(b), .24, .62, 43) if b % 1 == 0 else note(beat(b), .22, .42, 50))
    for u in range(8):
        bed['piano'].append(note(beat(5 + u / 4), .12, .55 if u % 2 == 0 else .38, 43 if u % 2 == 0 else 55))
    out = np.zeros((int(T0 * RATE) + RATE, 2))
    for v in ORDER:
        info = {'doc': {'duration': T0, 'capo': 0}, 'track': sorted(bed[v], key=lambda e: e['t']), 'tone': TRACK[v]['tone']}
        out += sound.render(v, info=info, intro=0, seconds=len(out) / RATE)[:len(out)]
    return out

def soundtrack():
    from scipy.signal import butter, sosfilt
    total = int(TOTAL * RATE)
    mix = np.zeros((total, 2))
    song, r = sf.read(WORK / 'song' / 'song.wav')
    assert r == RATE
    i0 = int(round(T0 * RATE)); n = min(len(song), total - i0)
    mix[i0:i0 + n] += song[:n]
    # intro: bed + spoken words, matched to the song's level
    bed = intro_bed()
    hp = butter(2, 110, 'highpass', fs=RATE, output='sos')
    words = np.zeros(len(bed))
    for wt, w in INTRO_WORDS:
        x = sosfilt(hp, clip(w, SONGDEF.tune('鸡' if w == 'ji' else w, 'Gm')))
        j = int((wt - .015) * RATE); words[j:j + len(x)] += x[:len(words) - j]
    bed_rms = np.sqrt(np.mean(bed[bed != 0] ** 2)) if np.any(bed) else 1
    words_rms = np.sqrt(np.mean(words[np.abs(words) > .02] ** 2))
    ref = np.sqrt(np.mean(song[int(8.6 * RATE):int(25 * RATE)] ** 2))     # first verse
    intro = bed / bed_rms * ref * .45 + (words / words_rms * ref * 1.1)[:, None]
    intro = SONGDEF.room(intro.mean(1), .9, .18)
    m = min(len(intro), total)
    fade = np.ones(m); a = int((T0 - .02) * RATE); fade[a:] = np.linspace(1, 0, m - a) if m > a else 1
    mix[:m] += intro[:m] * fade[:, None]
    mix /= np.abs(mix).max() / .9
    dest = WORK / 'mix.wav'
    sf.write(dest, mix.astype('float32'), RATE, subtype='FLOAT')
    return dest

def main():
    only = os.environ.get('NEST_PREVIEW')
    if only:
        for fi in (int(x) for x in only.split(',')):
            frame(fi).save(WORK / f'preview-{fi:05}.jpg', quality=88)
        return
    part = os.environ.get('NEST_PART')            # "i/n": render one slice of the frames
    if part:
        i, n = map(int, part.split('/'))
        a, b = NFR * i // n, NFR * (i + 1) // n
        silent = WORK / f'silent-{i}.mp4'
    else:
        a, b = 0, NFR
        silent = WORK / 'silent.mp4'
    if os.environ.get('NEST_MUX'):
        return mux()
    if not part:
        wav = soundtrack(); print('audio', wav, 'T0', round(T0, 3), 'frames', NFR, flush=True)
        if os.environ.get('NEST_AUDIO'): return
    enc = subprocess.Popen([str(FF), '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
                            '-vf', 'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium',
                            '-crf', '19', '-threads', '3', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', str(silent)],
                           stdin=subprocess.PIPE, creationflags=LOW)
    for fi in range(a, b):
        enc.stdin.write(frame(fi).tobytes())
        if fi % 300 == 0: print('frame', fi, '/', NFR, flush=True)
    enc.stdin.close(); enc.wait()
    if not part: mux()

def mux():
    """Join the slices (if any), add the soundtrack and loudness-normalise."""
    wav = WORK / 'mix.wav'
    parts = sorted(WORK.glob('silent-*.mp4'))
    silent = WORK / 'silent.mp4'
    if parts:
        lst = WORK / 'silent.txt'
        lst.write_text(''.join(f"file '{p.as_posix()}'\n" for p in parts), 'utf8')
        subprocess.run([str(FF), '-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(silent)], check=True, creationflags=LOW)
    master = WORK / '弦境扒万物 #01 · ji.mp4'
    subprocess.run([str(FF), '-nostdin', '-v', 'error', '-y', '-i', str(silent), '-i', str(wav), '-map', '0:v:0', '-map', '1:a:0',
                    '-map_metadata', '-1', '-map_chapters', '-1', '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad',
                    '-t', f'{NFR / FPS:.6f}', '-ac', '2', '-c:a', 'aac', '-b:a', '224k', '-metadata', 'title=弦境扒万物 #01 · ji《第一声》', '-movflags', '+faststart', str(master)],
                   check=True, creationflags=LOW)
    print('done', master, NFR, 'frames', flush=True)

if __name__ == '__main__':
    main()
