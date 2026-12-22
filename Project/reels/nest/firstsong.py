"""《第一声》: the original song of 弦境扒万物 #01 (words, melody and arrangement).

G minor, 112 BPM, 4/4, 78 bars (about 2'47"). The singing voice is CHiAKi
(DiffSinger), rendered on the CPU by D:\\TestForAI\\Tools\\Singing\\singer.py with
the "A" settings the user picked: breathiness −8 dB, tension +2, GENC +12,
pitch expressiveness 0.8, plus a vocal chain (body, presence, hiss shelf,
compression). The five original voice clips (鸡 唱 跳 rap 篮球 music) are
dropped into the gaps at line ends and in the interlude.

Usage:
  firstsong.py js      writes song.js for the capture (notes, chords, sections)
  firstsong.py audio   renders <work>/song/song.wav and lyrics.json
"""
import json, os, sys, time
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\abstract\01-ji'))
VOICE = Path(os.environ.get('NEST_VOICE', r'D:\ai_work_space\fretflow_work\abstract\src'))
SINGER = Path(r'D:\TestForAI\Tools\Singing')
RATE = 44100
BPM = 112
E8 = 30 / BPM
BAR = 8 * E8
PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
def K(n): return 12 * (int(n[-1]) + 1) + PC[n[:-1]]

# ---------------- form ----------------
SECTIONS = [('前奏', 0, 4, 'intro'), ('主歌一', 4, 8, 'verse1'), ('预副歌', 12, 4, 'pre'), ('副歌', 16, 8, 'chorus'),
            ('间奏', 24, 2, 'inter'), ('主歌二', 26, 8, 'verse2'), ('预副歌', 34, 4, 'pre'), ('副歌', 38, 8, 'chorus'),
            ('桥段', 46, 10, 'bridge'), ('最后副歌', 56, 16, 'final'), ('尾声', 72, 6, 'outro')]
BARS = 78
VERSE = ['Gm', 'Eb', 'Bb', 'F'] * 2
PRE = ['Cm7', 'Dm7', 'Ebmaj7', ('Dsus4', 'D7')]
CHORUS = ['Eb', 'F', 'Dm7', 'Gm', 'Cm7', 'F', 'Bb', ('Eb', 'D7')]
PROG = (['Gm', 'Eb', 'Bb', 'F'] + VERSE + PRE + CHORUS + ['Gm', 'F'] + VERSE + PRE + CHORUS +
        ['Eb', 'Bb', 'F', 'Gm', 'Eb', 'Bb', 'F', 'Gm', 'Cm7', 'D7'] + CHORUS * 2 + ['Gm', 'Eb', 'Cm7', 'D7', 'Gm', 'Gm'])
assert len(PROG) == BARS
def chord(b, u=0):
    c = PROG[b]
    return c if isinstance(c, str) else c[0 if u < 4 else 1]
def kind(b):
    for name, s, n, k in SECTIONS:
        if s <= b < s + n:
            return k, b - s
VOICING = {'Gm': (43, [58, 62, 67]), 'Cm7': (48, [58, 63, 67]), 'Dm7': (50, [60, 65, 69]), 'Ebmaj7': (51, [58, 62, 67]),
           'Dsus4': (50, [60, 67, 69]), 'D7': (50, [60, 66, 69]), 'Eb': (51, [58, 63, 67]), 'F': (53, [57, 60, 65]), 'Bb': (46, [58, 62, 65])}
TONES = {'Gm': (7, 10, 2), 'Cm7': (0, 3, 7, 10), 'Dm7': (2, 5, 9, 0), 'Ebmaj7': (3, 7, 10, 2), 'Dsus4': (2, 7, 9), 'D7': (2, 6, 9, 0),
         'Eb': (3, 7, 10), 'F': (5, 9, 0), 'Bb': (10, 2, 5)}

# ---------------- words and melody ----------------
# seg(bar in section, eighth, hanzi, pinyin, notes, steps). A note lasts its step,
# minus a breath when the step is two eighths or more. '~' carries the previous
# syllable onto a new pitch.
def seg(bar, u, han, py, notes, steps):
    han = list(han); py = py.split(); notes = notes.split(); steps = [float(s) for s in steps.split()]
    assert len(han) == len(py) == len(notes) == len(steps), (han, py, notes, steps)
    return dict(bar=bar, u=u, han=han, py=py, notes=notes, steps=steps)
TAIL = lambda bar, u, n, step: seg(bar, u, '~', '+', n, str(step))

V1 = [
    [seg(0, 0, '凌晨三点的房间', 'ling chen san dian de fang jian', 'D4 G4 G4 A4 Bb4 A4 G4', '1 1 1 1 1 1 2'),
     seg(1, 0, '只剩一盏台灯亮', 'zhi sheng yi zhan tai deng liang', 'G4 G4 F4 Eb4 F4 G4 G4', '1 1 1 1 1 1 2')],
    [seg(2, 0, '耳机里那段旋律', 'er ji li na duan xuan lv', 'D4 F4 F4 F4 G4 F4 D4', '1 1 1 1 1 1 2'),
     seg(3, 0, '我还扒不出模样', 'wo hai ba bu chu mo yang', 'F4 F4 Eb4 D4 C4 D4 C4', '1 1 1 1 1 1 2')],
    [seg(4, 0, '写满的草稿划掉', 'xie man de cao gao hua diao', 'D4 G4 G4 A4 Bb4 C5 Bb4', '1 1 1 1 1 1 2'),
     seg(5, 0, '又揉成纸团一筐', 'you rou cheng zhi tuan yi kuang', 'Bb4 Bb4 G4 G4 F4 Eb4 G4', '1 1 1 1 1 1 2')],
    [seg(6, 0, '窗外天快亮了', 'chuang wai tian kuai liang le', 'D4 F4 Bb4 Bb4 C5 Bb4', '1 1 1 1 1 3'),
     seg(7, 0, '是谁先开了嗓', 'shi shui xian kai le sang', 'A4 A4 G4 F4 G4 A4', '1 1 1 1 1 2'), ('鸡', 7, 7)],
]
V2 = [
    [seg(0, 0, '节拍器滴答滴答', 'jie pai qi di da di da', 'D4 G4 G4 A4 Bb4 A4 G4', '1 1 1 1 1 1 2'),
     seg(1, 0, '比我心跳还要慌', 'bi wo xin tiao hai yao huang', 'G4 G4 F4 Eb4 F4 G4 G4', '1 1 1 1 1 1 2')],
    [seg(2, 0, '干脆把鞋带系紧', 'gan cui ba xie dai ji jin', 'D4 F4 F4 F4 G4 F4 D4', '1 1 1 1 1 1 2'),
     seg(3, 0, '踩着拍子', 'cai zhe pai zi', 'F4 F4 Eb4 D4', '1 1 1 3'), ('跳', 3, 6)],
    [seg(4, 0, '嘴笨吵不过别人', 'zui ben chao bu guo bie ren', 'D4 G4 G4 A4 Bb4 C5 Bb4', '1 1 1 1 1 1 2'),
     seg(5, 0, '就把押韵当盾牌', 'jiu ba ya yun dang dun pai', 'Bb4 Bb4 G4 G4 F4 Eb4 G4', '1 1 1 1 1 1 2')],
    [seg(6, 0, '一句一句接下去', 'yi ju yi ju jie xia qu', 'D4 F4 Bb4 Bb4 C5 Bb4 F4', '1 1 1 1 1 1 2'),
     seg(7, 0, '这回轮到我', 'zhe hui lun dao wo', 'A4 A4 G4 F4 G4', '1 1 1 1 2'), ('rap', 7, 6)],
]
def pre(a, b, c, d):
    return [[seg(0, 1, a[0], a[1], 'Eb4 G4 Bb4 Bb4 C5 Bb4 G4', '1 1 1 1 1 1 2'),
             seg(1, 1, b[0], b[1], 'F4 A4 C5 C5 D5 C5 A4', '1 1 1 1 1 1 2')],
            [seg(2, 1, c[0], c[1], 'Bb4 C5 D5 Eb5 D5 C5 D5', '1 1 1 1 1 1 2'),
             seg(3, 1, d[0], d[1], 'D5 C5 A4 A4', '1 1 1 2'), ('唱', 3, 6)]]
P1 = pre(('心里装了好多话', 'xin li zhuang le hao duo hua'), ('嘴上偏偏不会讲', 'zui shang pian pian bu hui jiang'),
         ('那就借这根琴弦', 'na jiu jie zhe gen qin xian'), ('替我开口', 'ti wo kai kou'))
P2 = pre(('那些说不出口的', 'na xie shuo bu chu kou de'), ('那些没有放下的', 'na xie mei you fang xia de'),
         ('全都交给这根弦', 'quan dou jiao gei zhe gen xian'), ('替我大声', 'ti wo da sheng'))
LINE1 = [seg(0, 0, '从一个音开始', 'cong yi ge yin kai shi', 'Bb4 C5 D5 F5 Eb5 D5', '1 1 1 2 1 3'),
         seg(0, 9, '就已经足够', 'jiu yi jing zu gou', 'C5 D5 Eb5 D5 C5', '1 1 1 1 3')]
def chorus_a(tail):
    last = seg(0, 57, '只剩这首歌在走', 'zhi sheng zhe shou ge zai zou', 'Bb4 C5 Bb4 A4 C5 Bb4 A4', '1 1 1 1 1 1 1')
    return [LINE1,
            [seg(0, 16, '跑调也好笨拙也好', 'pao diao ye hao ben zhuo ye hao', 'D5 D5 C5 A4 D5 D5 C5 A4', '1 1 1 1 1 1 1 1'),
             seg(0, 24, '我不回头', 'wo bu hui tou', 'Bb4 A4 Bb4 G4', '1 1 1 5')],
            [seg(0, 32, '把今天的心跳', 'ba jin tian de xin tiao', 'G4 Bb4 C5 Bb4 C5 Eb5', '1 1 1 1 1 2'),
             seg(0, 39, '一格一格扒成节奏', 'yi ge yi ge pa cheng jie zou', 'D5 C5 D5 C5 D5 F5 Eb5 D5', '1 1 1 1 1 1 1 3')],
            [seg(0, 49, '等全世界都安静', 'deng quan shi jie dou an jing', 'D5 D5 Eb5 F5 Eb5 D5 C5', '1 1 1 1 1 1 2'), last]
            + ([TAIL(0, 64, 'G4', 4)] if tail else [])]
def chorus_b(tail):
    return [LINE1,
            [seg(0, 16, '没人鼓掌也好', 'mei ren gu zhang ye hao', 'D5 D5 C5 A4 D5 C5', '1 1 1 1 1 2'),
             seg(0, 23, '我自己点头', 'wo zi ji dian tou', 'C5 Bb4 A4 Bb4 G4', '1 1 1 1 5')],
            [seg(0, 32, '等第一束光', 'deng di yi shu guang', 'G4 Bb4 C5 Bb4 Eb5', '1 1 1 1 3'),
             seg(0, 39, '照到我写的这段前奏', 'zhao dao wo xie de zhe duan qian zou', 'D5 C5 D5 C5 D5 F5 Eb5 D5 C5', '1 1 1 1 1 1 1 1 2')],
            [seg(0, 49, '你会听见', 'ni hui ting jian', 'D5 D5 Eb5 F5', '1 1 1 3'),
             seg(0, 56, '是我先开的口', 'shi wo xian kai de kou', 'C5 Bb4 C5 D5 C5 A4', '1 1 1 1 1 3')]
            + ([TAIL(0, 64, 'G4', 3)] if tail else [])]
BRIDGE = [
    [seg(0, 1, '放学后的操场上', 'fang xue hou de cao chang shang', 'G4 G4 Bb4 Bb4 C5 Bb4 G4', '1 1 1 1 1 1 1'),
     seg(1, 0, '路灯为谁亮着', 'lu deng wei shui liang zhe', 'F4 F4 G4 F4 D4 F4', '1 1 1 1 1 3')],
    [seg(2, 0, '一个人投了很久', 'yi ge ren tou le hen jiu', 'F4 F4 A4 C5 C5 D5 C5', '1 1 1 1 1 1 2'),
     seg(3, 0, '陪我的只有', 'pei wo de zhi you', 'Bb4 A4 G4 A4 Bb4', '1 1 1 1 2'), ('篮球', 3, 6)],
    [seg(4, 0, '原来所有的喜欢', 'yuan lai suo you de xi huan', 'G4 G4 Bb4 Bb4 C5 Bb4 G4', '1 1 1 1 1 1 2'),
     seg(5, 0, '说到底是一件事', 'shuo dao di shi yi jian shi', 'F4 F4 G4 Bb4 C5 D5 Bb4', '1 1 1 1 1 1 2')],
    [seg(6, 0, '都想被谁听见', 'dou xiang bei shui ting jian', 'C5 C5 D5 C5 A4 C5', '1 1 1 1 1 3'),
     seg(7, 0, '都想发出声音', 'dou xiang fa chu sheng yin', 'Bb4 C5 D5 F5 Eb5 D5', '1 1 1 1 1 3')],
    [seg(8, 0, '把它们全部加起来', 'ba ta men quan bu jia qi lai', 'G4 Bb4 C5 Eb5 D5 C5 Bb4 C5', '1 1 1 1 1 1 1 1'),
     seg(9, 0, '原来就叫做', 'yuan lai jiu jiao zuo', 'A4 A4 C5 D5 D5', '1 1 1 1 2'), ('music', 9, 6)],
]
OUTRO = [[seg(2, 2, '天又亮了', 'tian you liang le', 'D5 C5 Bb4 G4', '1 1 1 4'), ('鸡', 4, 0)]]
LYRICS = [(4, V1), (12, P1), (16, chorus_a(True)), (26, V2), (34, P2), (38, chorus_b(False)), (46, BRIDGE),
          (56, chorus_a(False)), (64, chorus_b(True)), (72, OUTRO)]
FILL = [(25, 0, '唱'), (25, 2, '跳'), (25, 4, 'rap'), (25, 6, '篮球')]   # the interlude repeats the four words

def melody():
    """Sung notes (start s, length s, midi, pinyin) and the lyric lines for the captions."""
    notes, lines, words = [], [], []
    for start, part in LYRICS:
        for line in part:
            chars, word = [], None
            segs = [s for s in line if isinstance(s, dict)]
            for x in line:
                if isinstance(x, tuple):
                    w, b, u = x; word = (w, (start + b) * BAR + u * E8)
            for s in segs:
                u = (start + s['bar']) * 8 + s['u']
                for i, (h, p, n, st) in enumerate(zip(s['han'], s['py'], s['notes'], s['steps'])):
                    t = u * E8
                    nxt_tail = False
                    if i == len(s['han']) - 1:
                        later = segs[segs.index(s) + 1:] if s in segs else []
                        nxt_tail = bool(later and later[0]['py'][0] == '+')
                    ln = st if (st < 2 or nxt_tail) else st - .4
                    notes.append((round(t, 4), round(ln * E8, 4), K(n), p))
                    if h != '~':
                        chars.append((h, round(t, 3), round(t + ln * E8, 3)))
                    else:
                        if chars[-1][0] == ' ': chars.pop()
                        chars[-1] = (chars[-1][0], chars[-1][1], round(t + ln * E8, 3))
                    u += st
                chars.append((' ', chars[-1][2], chars[-1][2]))
            chars.pop()
            if word:
                words.append(word)
            lines.append(dict(t0=chars[0][1], t1=max(c[2] for c in chars), chars=chars, word=word))
    for b, u, w in FILL:
        words.append((w, b * BAR + u * E8))
    notes.sort()
    words.sort(key=lambda x: x[1])
    return notes, lines, words

# ---------------- arrangement ----------------
HOOK = {  # (note, step) per bar
    'Gm': [('G4', 1), ('Bb4', 1), ('D5', 2), ('C5', 1), ('Bb4', 1), ('A4', 1), ('Bb4', 1)],
    'Eb': [('G4', 3), ('F4', 1), ('G4', 1), ('Bb4', 1), ('Eb5', 2)],
    'Bb': [('D5', 1), ('C5', 1), ('Bb4', 2), ('F4', 1), ('Bb4', 1), ('D5', 1), ('F5', 1)],
    'F': [('Eb5', 2), ('D5', 1), ('C5', 1), ('A4', 4)],
}

def arrangement():
    """Per instrument: list of (t, midi, length, level). Times in song seconds."""
    P, G, U, V = [], [], [], []
    def add(lst, t, ks, d, v):
        for k in ks: lst.append((round(t, 4), int(k), round(d, 4), round(v, 3)))
    prev_pad = K('G4')
    for b in range(BARS):
        k, i = kind(b)
        for half in (0, 1):
            c = chord(b, half * 4)
            root, rh = VOICING[c]
            t = b * BAR + half * 4 * E8
            h4 = 4 * E8
            stop = (k == 'bridge' and i == 9 and half == 1)     # silence for "music"
            last = (b >= 76)
            if last:
                if b == 76 and half == 0:
                    add(P, t, [root, root + 12], 2 * BAR * .95, .62); add(P, t, rh, 2 * BAR * .9, .42)
                    add(G, t, [55, 62, 67, 70], 2 * BAR * .9, .45)
                    add(V, t, [K('D5')], 2 * BAR * .85, .5)
                continue
            # ---- piano
            if k in ('intro', 'inter', 'outro') and half == 0 and c in HOOK and not (k == 'outro' and i >= 2):
                u = 0
                for n, st in HOOK[c]:
                    add(P, t + u * E8, [K(n)], st * E8 * 1.05, .75 if k == 'intro' else .6); u += st
                add(P, t, [root], BAR * .95, .62)
            elif k in ('intro', 'inter', 'outro') and half == 1:
                pass
            elif k == 'outro':
                add(P, t, [root, root + 12], BAR * .95, .5); add(P, t, rh, BAR * .95, .32)
            elif k in ('verse1', 'verse2', 'pre'):
                add(P, t, [root], h4 * .95, .5 if k != 'verse1' else .45)
                add(P, t, rh, h4 * .95, .28 if k == 'verse1' else .32)
            elif k in ('chorus', 'final'):
                add(P, t, [root, root + 12], h4 * .9, .62)
                for q in (0, 2):
                    add(P, t + q * E8, [x + (12 if k == 'final' else 0) for x in rh], E8 * 1.6, .34 if q else .4)
            elif k == 'bridge':
                if stop:
                    add(P, t, [root, root + 12], E8 * 1.6, .6); add(P, t, rh, E8 * 1.6, .45)
                elif i >= 8:
                    for q in (0, 2):
                        add(P, t + q * E8, [root], E8 * 1.8, .6); add(P, t + q * E8, rh, E8 * 1.6, .4)
                else:
                    add(P, t, [root], h4 * .98, .5)
                    arp = [rh[0] + 12, rh[1] + 12, rh[2] + 12, rh[1] + 12]
                    for q in range(4):
                        add(P, t + q * E8, [arp[q]], E8 * 1.5, .3)
            # ---- guitar
            g = [root + 12 if root < 48 else root, root + 7 + (12 if root < 48 else 0), rh[0] + 12, rh[1] + 12, rh[2]]
            strum = k in ('chorus', 'final', 'inter') or (k == 'bridge' and i >= 8)
            arp = k in ('verse1', 'verse2', 'pre') or (k == 'bridge' and 4 <= i < 8) or k == 'intro' or (k == 'outro' and i < 2)
            if stop:
                add(G, t, g, E8 * 1.4, .5)
            elif strum:
                hits = ((0, .5), (1.5, .36), (2.5, .32), (3, .36)) if k != 'bridge' else ((0, .5), (2, .45))
                for u, v in hits:
                    add(G, t + u * E8, g if u == 0 else g[1:], E8 * (1.4 if u else 2), v)
            elif arp and not (k == 'verse1' and i < 2):
                for q, j in enumerate((0, 2, 3, 4)):
                    add(G, t + q * E8, [g[j]], E8 * 1.8, .36 if k == 'verse1' else .38)
            # ---- ukulele: offbeat chops
            tri = [x + 12 if x < 60 else x for x in rh]
            if k in ('chorus', 'final', 'inter', 'verse2') and not stop:
                for u in ((1, 3) if k != 'final' else (1, 2, 3)):
                    add(U, t + u * E8, tri, E8 * .45, .3 if k != 'verse2' else .22)
            # ---- violin: one held chord tone per half bar, nearest to the last one
            play_v = (k in ('verse2', 'pre', 'chorus', 'final', 'inter', 'outro') or (k == 'verse1' and i >= 4) or
                      (k == 'intro' and i >= 2) or k == 'bridge')
            if play_v:
                lo, hi = (K('F4'), K('D5'))
                cands = [m for m in range(lo, hi + 1) if m % 12 in TONES[c]]
                tone = min(cands, key=lambda m: (abs(m - prev_pad), m))
                prev_pad = tone
                up = 12 if k == 'final' else 0
                ln = E8 * 3.8 if stop else h4 * 1.02
                lvl = .36 if k in ('verse1', 'intro') else .48 if k == 'bridge' else .44
                if half == 1 and not isinstance(PROG[b], tuple) and not stop and V and abs(V[-1][1] - (tone + up)) == 0:
                    # same chord, same note: hold it across the bar instead of re-bowing
                    t0, kk, dd, vv = V[-1]; V[-1] = (t0, kk, round(dd + h4, 4), vv)
                else:
                    add(V, t, [tone + up], ln, lvl)
    out = {}
    for inst, lst in (('piano', P), ('guitar', G), ('ukulele', U), ('violin', V)):
        best = {}
        for t, k, d, v in lst:      # one note per pitch per moment
            if (t, k) not in best or best[(t, k)][3] < v:
                best[(t, k)] = (t, k, d, v)
        out[inst] = sorted(best.values())
    return out

def drums(total):
    from scipy.signal import butter, sosfilt
    out = np.zeros(total)
    rng = np.random.default_rng(3)
    def put(t, x, g):
        i = int(t * RATE)
        if i < total: out[i:i + len(x)] += x[:total - i] * g
    tk = np.arange(int(.35 * RATE)) / RATE
    kick = np.sin(2 * np.pi * (48 * tk + 90 * (1 - np.exp(-tk * 30)) / 30)) * np.exp(-tk * 9)
    ts = np.arange(int(.25 * RATE)) / RATE
    snare = sosfilt(butter(2, 1800, 'highpass', fs=RATE, output='sos'), rng.standard_normal(len(ts))) * np.exp(-ts * 22) * .5 + \
        np.sin(2 * np.pi * 190 * ts) * np.exp(-ts * 30) * .3
    th = np.arange(int(.05 * RATE)) / RATE
    hat = sosfilt(butter(2, 7000, 'highpass', fs=RATE, output='sos'), rng.standard_normal(len(th))) * np.exp(-th * 90)
    tc = np.arange(int(1.8 * RATE)) / RATE
    crash = sosfilt(butter(2, 4000, 'highpass', fs=RATE, output='sos'), rng.standard_normal(len(tc))) * np.exp(-tc * 2.6) * .5
    def bt(b, u=0): return b * BAR + u * E8
    for b in range(BARS):
        k, i = kind(b)
        if k in ('chorus', 'final', 'inter'):
            put(bt(b), kick, .55); put(bt(b, 3), kick, .35); put(bt(b, 4), kick, .5)
            put(bt(b, 2), snare, .38); put(bt(b, 6), snare, .38)
            for u in range(8): put(bt(b, u), hat, .16 if u % 2 else .1)
            if i == 0 and k != 'inter': put(bt(b), crash, .5)
            if k == 'final' and i == 8: put(bt(b), crash, .45)
        elif k == 'verse2' or k == 'pre':
            put(bt(b), kick, .4); put(bt(b, 4), kick, .3)
            if k == 'verse2': put(bt(b, 2), snare, .18); put(bt(b, 6), snare, .18)
            for u in range(1, 8, 2): put(bt(b, u), hat, .09)
            if k == 'pre' and i == 3:
                for u in (4, 5, 6, 7): put(bt(b, u), snare, .12 + .05 * (u - 4))
        elif k == 'verse1':
            if i >= 2: put(bt(b), kick, .3)
            if i >= 4:
                for u in range(1, 8, 2): put(bt(b, u), hat, .08)
        elif k == 'intro' and i >= 2:
            for u in range(1, 8, 2): put(bt(b, u), hat, .06)
        elif k == 'bridge':
            if 4 <= i < 8:
                put(bt(b), kick, .35)
                for u in range(1, 8, 2): put(bt(b, u), hat, .08)
            elif i == 8:
                for u in range(0, 8, 2): put(bt(b, u), kick, .45)
                for u in range(8): put(bt(b, u), snare, .1 + .025 * u)
            elif i == 9:
                put(bt(b), kick, .5)
                for q in range(11): put(bt(b, q / 2), snare, .25 + .02 * q)
        elif k == 'outro':
            if i == 0: put(bt(b), kick, .45); put(bt(b), crash, .3)
            if i == 4: put(bt(b), kick, .5); put(bt(b), crash, .35)
    return out

# ---------------- capture data ----------------
def song_js():
    parts = arrangement()
    duration = round(BARS * BAR + .8, 4)
    chords, last = [], None
    for b in range(BARS):
        for u in (0, 4):
            c = chord(b, u)
            if c != last:
                chords.append({'t': round(b * BAR + u * E8, 4), 'name': c, 'c': 1}); last = c
    segments, prev = [], None
    for name, s, n, k in SECTIONS:
        if name != prev:
            segments.append({'t': round(s * BAR, 4), 'name': name}); prev = name
    data = {'duration': duration, 'chords': chords, 'segments': segments,
            'notes': {inst: sorted([[t, k, 1, d] for t, k, d, v in lst]) for inst, lst in parts.items()}}
    js = ("// 弦境扒万物 #01：《第一声》（G 小调，112 BPM，78 小节）。由 firstsong.py 生成，勿手改。\n"
          "// 四个乐器的谱：小提琴=唱，尤克里里=跳，吉他=rap，钢琴=篮球。人声与原声词不在画面里。\n"
          "const SONG={bpm:112,bars:%d,parts:{violin:{entry:0,label:'唱',layer:2,mode:'lead'},ukulele:{entry:0,label:'跳',layer:3,mode:'finger'},"
          "guitar:{entry:0,label:'rap',layer:4,mode:'finger'},piano:{entry:0,label:'篮球',layer:5,mode:'finger'}}}\n"
          "const FIRST=%s\n"
          "function buildSong(M,inst){\n"
          "  M.useInstrument(inst)\n"
          "  const P=SONG.parts[inst],circled='①②③④⑤'\n"
          "  return {version:1,instrument:inst,title:'第 '+circled[P.layer-1]+' 层 · '+P.label,key:'Gm',bpm:SONG.bpm,meter:4,offset:0,capo:0,\n"
          "    duration:FIRST.duration,notes:FIRST.notes[inst],chords:FIRST.chords,segments:FIRST.segments,\n"
          "    wave:Array.from({length:800},(_,k)=>.25+.2*Math.abs(Math.sin(k*.37))+.12*Math.abs(Math.sin(k*1.9))),stem:false,arrangement:'弦境扒万物 #01《第一声》'}\n"
          "}\n") % (BARS, json.dumps(data, separators=(',', ':')))
    (HERE / 'song.js').write_text(js, 'utf8')
    print('song.js', {k: len(v) for k, v in data['notes'].items()}, 'duration', duration)

# ---------------- audio ----------------
SPEECH = {'鸡': 55.87, '唱': 50.67, 'rap': 48.06, '篮球': 45.79, 'music': 47.9}
FILE = {'鸡': 'ji_b', '唱': 'chang', '跳': 'tiao', 'rap': 'rap', '篮球': 'lanqiu', 'music': 'music'}
def chord_at_time(t):
    b = min(BARS - 1, int(t / BAR + 1e-6)); u = (t - b * BAR) / E8
    return chord(b, u)
def tune(word, c):
    m = SPEECH.get(word)
    if m is None: return 0.0
    best = min((k for k in range(36, 72) if k % 12 in TONES[c]), key=lambda k: abs(k - m))
    return float(np.clip(best - m, -1.6, 1.6))

STEM_DB = {'piano': -15.0, 'guitar': -15.0, 'violin': -15.5, 'ukulele': -16.5}   # active RMS of each part

def vocal_chain(v):
    from scipy.signal import butter, sosfilt, lfilter
    def peq(x, f, g, q):
        a = 10 ** (g / 40); w = 2 * np.pi * f / RATE; al = np.sin(w) / (2 * q)
        b = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a]); c = np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
        return lfilter(b / c[0], c / c[0], x)
    def shelf(x, f, g):
        a = 10 ** (g / 40); w = 2 * np.pi * f / RATE; al = np.sin(w) / 2 * np.sqrt(2); cs = np.cos(w); sa = 2 * np.sqrt(a) * al
        b = np.array([a * ((a + 1) + (a - 1) * cs + sa), -2 * a * ((a - 1) + (a + 1) * cs), a * ((a + 1) + (a - 1) * cs - sa)])
        c = np.array([(a + 1) - (a - 1) * cs + sa, 2 * ((a - 1) - (a + 1) * cs), (a + 1) - (a - 1) * cs - sa])
        return lfilter(b / c[0], c / c[0], x)
    v = sosfilt(butter(2, 90, 'highpass', fs=RATE, output='sos'), v)
    v = peq(v, 260, 2.5, .8); v = peq(v, 2800, 2.0, 1.0); v = shelf(v, 8500, -4.0)
    v = v / (np.abs(v).max() + 1e-9)
    # compressor: −18 dB threshold, 3:1, 5 ms attack, 80 ms release (envelope by one-pole filters)
    env = np.abs(v)
    ka, kr = np.exp(-1 / (.005 * RATE)), np.exp(-1 / (.08 * RATE))
    e = np.empty_like(env); s = 0.0
    for i in range(len(env)):
        x = env[i]; k = ka if x > s else kr; s = k * s + (1 - k) * x; e[i] = s
    lvl = 20 * np.log10(np.maximum(e, 1e-6))
    return v * 10 ** (np.minimum(0, (-18 - lvl) * (1 - 1 / 3)) / 20)

def room(x, seconds=1.1, wet=.22, seed=5):
    from scipy.signal import fftconvolve
    rng = np.random.default_rng(seed)
    n = int(RATE * seconds); shape = (1 - np.arange(n) / n) ** 3.4; pre = int(.018 * RATE)
    l = np.concatenate([np.zeros(pre), (2 * rng.random(n) - 1) * shape]); r = np.concatenate([np.zeros(pre + 60), (2 * rng.random(n) - 1) * shape])
    l /= np.sqrt((l ** 2).sum()); r /= np.sqrt((r ** 2).sum())
    return np.stack([x + fftconvolve(x, l)[:len(x)] * wet, x + fftconvolve(x, r)[:len(x)] * wet], 1)

def vocal_openutau(out, curves):
    """Render the vocal with OpenUtau-Chiaki's own command line (the app's phonemizer,
    Load Rendered Pitch and renderer), aligned to song time. Returns a mono array."""
    import subprocess, soundfile as sf
    cli = SINGER / 'OpenUtau-Chiaki' / 'current' / 'OpenUtau.Cli.exe'
    notes, lines, _ = melody()
    TPS = 480 / (60 / BPM)                    # ticks per second
    hanzi = {}
    for ln in lines:
        for h, t0, t1 in ln['chars']:
            if h.strip(): hanzi[round(t0, 3)] = h
    score, tick = [], 0
    for st, du, k, p in notes:
        a, b = round(st * TPS), round((st + du) * TPS)
        if a > tick: score.append({'rest': a - tick})
        elif a < tick: a = tick
        lyric = '+' if p == '+' else hanzi.get(round(st, 3), p)
        score.append([lyric, int(k), max(30, b - a)]); tick = a + max(30, b - a)
    score.append({'rest': 960})
    js = out / 'vocal-score.json'
    js.write_text(json.dumps({'bpm': BPM, 'singer': 'Chiaki', 'phonemizer': 'OpenUtau.Core.DiffSinger.DiffSingerChinesePhonemizer',
                              'notes': score}, ensure_ascii=False), 'utf8')
    ustx = out / 'vocal.ustx'
    r = subprocess.run([str(cli), 'ustx', str(js), '--out', str(ustx), '--prefs', 'default'], capture_output=True, text=True, encoding='utf8',
                       creationflags=0x4000)
    info = json.loads(r.stdout)
    first = next(round(n[0] * TPS) for n in notes)
    lead = (info['start_tick'] - first) / TPS        # the project starts with extra ticks before our time 0
    wav = out / 'vocal-ou.wav'
    cmd = [str(cli), 'render', str(ustx), '--out', str(wav), '--load-pitch', 'all', '--seed', '7', '--prefs', 'default', '--runner', 'cpu']
    for c, v in curves.items(): cmd += ['--curve', f'{c}={v}']
    t0 = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf8', creationflags=0x4000)
    if r.returncode:
        raise RuntimeError(r.stderr[-800:])
    x, sr = sf.read(wav)
    if x.ndim > 1: x = x.mean(1)
    i = int(round(lead * RATE))
    print('openutau vocal', round(time.time() - t0, 1), 's, lead', round(lead, 3), 's', flush=True)
    return x[i:] if i >= 0 else np.concatenate([np.zeros(-i), x])

def audio():
    import soundfile as sf
    from scipy.signal import butter, sosfilt
    sys.path.insert(0, str(SINGER)); sys.path.insert(0, str(HERE.parent))
    import singer, sound
    out = WORK / 'song'; out.mkdir(parents=True, exist_ok=True)
    notes, lines, words = melody()
    total = int((BARS * BAR + 2.5) * RATE)
    # vocal phrases split at gaps
    phrases, cur, last = [], [], None
    for st, du, k, p in notes:
        if cur and (st - last > .05) and p != '+':
            phrases.append(cur); cur = []
        cur.append((st, du, k, p)); last = st + du
    phrases.append(cur)
    vox = np.zeros(total); t0 = time.time()
    use_ou = os.environ.get('FIRSTSONG_VOCAL', 'ou') == 'ou'
    if use_ou:
        curves = json.loads(os.environ.get('FIRSTSONG_CURVES', '{"brec": -50, "tenc": 30, "genc": 10, "pexp": 60}'))
        if os.environ.get('FIRSTSONG_REUSE') and (out / 'vocal.wav').is_file(): x = sf.read(out / 'vocal.wav')[0]
        else: x = vocal_openutau(out, curves)
        vox[:min(total, len(x))] = x[:total]; phrases = []
    elif os.environ.get('FIRSTSONG_REUSE') and (out / 'vocal-raw.wav').is_file():
        vox[:] = sf.read(out / 'vocal-raw.wav')[0][:total]; phrases = []
    for n, ph in enumerate(phrases):
        st, w = singer.render_phrase(ph, gender=-0.12, expr=.8, breath_db=-8, tension_add=2)
        i = int(round(st * RATE))
        if i < 0: w = w[-i:]; i = 0
        vox[i:i + len(w)] += w[:total - i]
        if n % 8 == 0: print('vocal', n + 1, '/', len(phrases), round(time.time() - t0), 's', flush=True)
    if phrases: sf.write(out / 'vocal-raw.wav', vox.astype('float32'), RATE)
    v = vox if use_ou else vocal_chain(vox)
    v *= .32 / np.sqrt(np.mean(v[np.abs(v) > .01] ** 2)) * .55
    band = np.zeros((total, 2))
    tones = {'piano': ('piano', .9), 'guitar': ('steel', .62), 'ukulele': ('uke', .5), 'violin': ('violin', .7)}
    for inst, lst in arrangement().items():
        tone, g = tones[inst]
        spread = .011 if inst in ('guitar', 'ukulele') else .006 if inst == 'piano' else 0
        track, seen = [], {}
        for t, k, d, lv in lst:
            j = seen.get(t, 0); seen[t] = j + 1
            track.append({'t': round(t + j * spread, 4), 'tech': '', 'notes': [{'k': k, 'd': d, 'v': lv}]})
        track.sort(key=lambda e: e['t'])
        info = {'doc': {'duration': total / RATE, 'capo': 0}, 'track': track, 'tone': tone}
        x = sound.render(inst, info=info, intro=0, seconds=total / RATE)[:total]
        # Balance by level while playing: the piano samples are ~10–18 dB hotter than
        # the others, which buried guitar, ukulele and violin.
        m = x.mean(1); hop = int(.4 * RATE)
        rms = np.array([np.sqrt(np.mean(m[i:i + hop] ** 2)) for i in range(0, len(m) - hop, hop)])
        active = np.median(rms[rms > rms.max() * .03])
        x *= 10 ** (STEM_DB[inst] / 20) / active
        band += x
        print('band', inst, len(track), 'gain dB', round(20 * np.log10(10 ** (STEM_DB[inst] / 20) / active), 1), flush=True)
    band /= np.abs(band).max() / .55
    # the instrumental intro is sparse: lift it ~5 dB, back to unity over the first verse bar
    lift = np.interp(np.arange(total) / RATE, [0, 4 * BAR - .3, 4 * BAR + .3], [1.45, 1.45, 1.0])
    band *= lift[:, None]
    kit = drums(total) * .5
    kit = np.tanh(kit * 2.2) / 2.2          # tame the kick peaks before the mix bus limiter
    band += kit[:, None] * .8
    hp = butter(2, 110, 'highpass', fs=RATE, output='sos')
    wv = np.zeros(total); placed = []
    for w, t in words:
        x, r = sf.read(VOICE / f'w_{FILE[w]}.wav')
        if x.ndim > 1: x = x.mean(1)
        sh = tune(w, chord_at_time(t))
        x = np.interp(np.arange(0, len(x) - 1, r / RATE * 2 ** (sh / 12)), np.arange(len(x)), x)
        i = int((t - .015) * RATE); wv[i:i + len(x)] += sosfilt(hp, x)[:total - i] * .6
        placed.append((w, round(t, 4), round(sh, 2)))
    fade = int(1.5 * RATE)
    if use_ou:
        # OpenUtau-Chiaki's tested CHiAKi mix: vocal EQ, compression, de-essing and reverb, levels and limiter.
        import subprocess
        inst = band.copy()
        inst[-fade:] *= np.linspace(1, 0, fade)[:, None]
        thr = 3 * np.sqrt(np.mean(inst ** 2))      # soft knee on the few piano/kick peaks
        over = np.abs(inst) > thr
        inst[over] = np.sign(inst[over]) * thr * (1 + .6 * np.tanh((np.abs(inst[over]) - thr) / (.6 * thr)))
        inst /= np.abs(inst).max() / .9
        sf.write(out / 'instrumental.wav', inst.astype('float32'), RATE, subtype='FLOAT')
        sung = np.sqrt(np.mean(vox[np.abs(vox) > .02] ** 2)); said = np.sqrt(np.mean(wv[np.abs(wv) > .02] ** 2))
        stem = vox + wv * (sung / said) * 1.05     # the spoken clips go through the vocal chain at singing level
        sf.write(out / 'vocal-stem.wav', (stem / (np.abs(stem).max() + 1e-9) * .9).astype('float32'), RATE, subtype='FLOAT')
        if not (out / 'vocal.wav').is_file() or not os.environ.get('FIRSTSONG_REUSE'):
            sf.write(out / 'vocal.wav', (vox / (np.abs(vox).max() + 1e-9) * .9).astype('float32'), RATE, subtype='FLOAT')
        cli = SINGER / 'OpenUtau-Chiaki' / 'current' / 'OpenUtau.Cli.exe'
        r = subprocess.run([str(cli), 'mix', str(out / 'vocal-stem.wav'), str(out / 'instrumental.wav'), '--out', str(out / 'song.wav'), '--space', 'room'],
                           capture_output=True, text=True, encoding='utf8', creationflags=0x4000)
        if r.returncode: raise RuntimeError(r.stderr[-800:])
        print('mix', r.stdout[:900], flush=True)
    else:
        mix = band + room(v + wv)
        mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
        mix /= np.abs(mix).max() / .9
        sf.write(out / 'song.wav', mix.astype('float32'), RATE, subtype='FLOAT')
    (out / 'lyrics.json').write_text(json.dumps({'lines': lines, 'words': placed, 'bars': BARS, 'bar': BAR,
                                                 'sections': [(n, s * BAR) for n, s, _, _ in SECTIONS]}, ensure_ascii=False, indent=0), 'utf8')
    print('done', out / 'song.wav', round(total / RATE, 1), 's', round(time.time() - t0), 's', flush=True)

if __name__ == '__main__':
    {'js': song_js, 'audio': audio}[sys.argv[1]]()
