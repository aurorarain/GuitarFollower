"""Offline DiffSinger renderer for the CHiAKi voicebank, CPU only.

Follows OpenUtau's DiffSinger pipeline (DiffSingerBasePhonemizer, DiffSingerPitch,
DiffSingerVariance, DiffSingerRenderer): dsdict phonemes → linguistic + duration
models → phoneme alignment to the notes → pitch model → variance model →
acoustic model → vocoder.

A phrase is a list of notes (start_s, dur_s, midi, lyric); lyric is a pinyin
syllable, or '+' to extend the previous syllable onto a new pitch (melisma).
render_phrase returns (start_s, mono float32 samples at 44.1 kHz).
"""
import json, re
from pathlib import Path
import numpy as np
import onnxruntime as ort

VB = Path(r'D:\TestForAI\Tools\Singing\Chiaki')
SR, HOP = 44100, 512
FRAME_MS = HOP / SR * 1000
HEAD = TAIL = 8
PAD_MS = 500.0
STEPS_AC, STEPS_VAR, STEPS_PITCH, DEPTH = 20, 40, 10, 0.3

def _session(name):
    o = ort.SessionOptions()
    o.intra_op_num_threads = 3
    o.inter_op_num_threads = 1
    o.log_severity_level = 3
    return ort.InferenceSession(str(VB / name), o, providers=['CPUExecutionProvider'])

def _dict():
    text = (VB / 'dsdur' / 'dsdict-zh.yaml').read_text('utf8')
    entries, kinds = {}, {}
    for g, ph in re.findall(r'\{grapheme: "?([^",]+)"?, phonemes: \[([^\]]*)\]\}', text):
        entries[g] = [p.strip() for p in ph.split(',') if p.strip()]
    for s, k in re.findall(r'\{symbol: "?([^",]+)"?, type: (\w+)\}', text):
        kinds[s] = k
    return entries, kinds

ENTRIES, KINDS = _dict()
TOKENS = json.loads((VB / 'files' / 'phonemes.json').read_text('utf8'))
LANGS = json.loads((VB / 'files' / 'languages.json').read_text('utf8'))
EMB = np.fromfile(VB / 'embeds' / 'chiaki.emb', dtype='<f4').reshape(1, 1, -1)
_S = {}
STATS = {}
def S(name):
    if name not in _S:
        _S[name] = _session(name)
    return _S[name]

def is_vowel(p): return KINDS.get(p) == 'vowel'
def lang(p): return LANGS.get(p.split('/')[0], 0) if '/' in p else 0
def tok(p): return TOKENS[p]

def to_frames(ms_list):
    out, acc, prev = [], 0.0, 0
    for d in ms_list:
        acc += d
        f = int(np.round(acc / FRAME_MS + .5))
        out.append(f - prev); prev = f
    return out

def phonemes(lyric):
    if lyric not in ENTRIES:
        raise KeyError(f'no pinyin entry for {lyric!r}')
    return ENTRIES[lyric]

def spk(n): return np.repeat(EMB, n, axis=1).astype('float32')

def align(notes):
    """Phoneme positions (ms) for one phrase, like DiffSingerBasePhonemizer.ProcessPart."""
    words = []  # (start_ms, end_ms, tone, phonemes)
    for st, du, midi, ly in notes:
        if ly == '+':
            words[-1][1] = (st + du) * 1000
            continue
        words.append([st * 1000, (st + du) * 1000, midi, phonemes(ly)])
    groups = [[words[0][0] - PAD_MS, words[0][2], ['SP']]]
    for st, en, tone, phs in words:
        first = next((i for i, p in enumerate(phs) if is_vowel(p)), 0)
        groups[-1][2].extend(phs[:first])
        groups.append([st, tone, phs[first:]])
    groups[0][0] = words[0][0] - PAD_MS
    end_ms = words[-1][1]
    pos = [g[0] for g in groups] + [end_ms]
    toks = [p for g in groups for p in g[2]]
    word_div = np.array([[len(g[2]) for g in groups]], 'int64')
    word_dur = np.array([to_frames(np.diff(pos))], 'int64')
    t = np.array([[tok(p) for p in toks]], 'int64')
    lg = np.array([[lang(p) for p in toks]], 'int64')
    enc, mask = S('files/linguistic-dur.onnx').run(None, {'tokens': t, 'languages': lg, 'word_div': word_div, 'word_dur': word_dur})
    ph_midi = np.array([[g[1] for g in groups for _ in g[2]]], 'int64')
    dur = S('files/dur.onnx').run(None, {'encoder_out': enc, 'x_masks': mask, 'ph_midi': ph_midi, 'spk_embed': spk(len(toks))})[0][0]
    # Alignment: leading consonants keep their predicted length and end on the
    # first note; every later group is stretched to fill its note.
    counts = np.cumsum([len(g[2]) for g in groups])
    positions = []
    def stretch(src, ratio, end):
        start = end - sum(src) * ratio
        return list(start + np.concatenate([[0], np.cumsum(np.array(src) * ratio)])[:-1])
    positions += stretch(list(dur[1:counts[0]]), FRAME_MS, pos[1])
    for k in range(1, len(groups)):
        a, b = counts[k - 1], counts[k]
        src = list(dur[a:b])
        ratio = (pos[k + 1] - pos[k]) / max(1e-6, sum(src))
        positions += stretch(src, ratio, pos[k + 1])
    phs = toks[1:]
    phones = []
    for i, p in enumerate(phs):
        e = positions[i + 1] if i + 1 < len(positions) else end_ms
        phones.append((p, positions[i], e - positions[i]))
    return phones, words

def render_phrase(notes, gender=0.0, expr=1.0, pitch_blend=0.0, tune=True, breath_db=0.0, tension_add=0.0, seed=None):
    phones, words = align(notes)
    start_ms = phones[0][1] - HEAD * FRAME_MS
    segs = [('SP', HEAD * FRAME_MS)] + [(p, d) for p, _, d in phones] + [('SP', TAIL * FRAME_MS)]
    ph_dur = np.array([to_frames([d for _, d in segs])], 'int64')
    n = int(ph_dur.sum())
    t = np.array([[tok(p) for p, _ in segs]], 'int64')
    lg = np.array([[lang(p) for p, _ in segs]], 'int64')
    # note timeline for the pitch model
    nd, nm = [notes[0][0] * 1000 - start_ms], [notes[0][2]]
    prev_end = notes[0][0] * 1000
    for st, du, midi, ly in notes:
        gap = st * 1000 - prev_end
        if gap > 0:
            nd.append(gap); nm.append(midi)
        nd.append(du * 1000); nm.append(midi)
        prev_end = (st + du) * 1000
    nd.append(TAIL * FRAME_MS); nm.append(notes[-1][2])
    note_dur = to_frames(nd)
    note_dur[-1] += n - sum(note_dur)
    enc, _ = S('files/linguistic-pitch.onnx').run(None, {'tokens': t, 'languages': lg, 'ph_dur': ph_dur})
    pitch = S('files/pitch.onnx').run(None, {
        'encoder_out': enc, 'ph_dur': ph_dur, 'note_midi': np.array([nm], 'float32'), 'note_dur': np.array([note_dur], 'int64'),
        'pitch': np.full((1, n), 60, 'float32'), 'expr': np.full((1, n), expr, 'float32'), 'retake': np.ones((1, n), bool),
        'spk_embed': spk(n), 'steps': np.array(STEPS_PITCH, 'int64')})[0]
    if pitch_blend:
        flat = np.repeat(np.array(nm, 'float32'), note_dur)[None, :n]
        pitch = pitch * (1 - pitch_blend) + flat * pitch_blend
    if tune:
        # Keep the model's slides and vibrato, but centre each note on its pitch:
        # subtract the median deviation over the middle of every sung note.
        edges = np.concatenate([[0], np.cumsum(note_dur)])
        off = np.zeros(n, 'float32')
        for i in range(1, len(note_dur) - 1):
            a, b = edges[i], edges[i + 1]
            if b - a < 4:
                continue
            mid = pitch[0, a + (b - a) // 4:b - (b - a) // 6]
            off[a:b] = np.median(mid) - nm[i]
        k = np.ones(7) / 7
        off = np.convolve(np.pad(off, 3, mode='edge'), k, 'valid')
        pitch = pitch - off[None, :]
    enc, _ = S('files/linguistic-variance.onnx').run(None, {'tokens': t, 'languages': lg, 'ph_dur': ph_dur})
    br, te = S('files/variance.onnx').run(None, {
        'encoder_out': enc, 'ph_dur': ph_dur, 'pitch': pitch.astype('float32'), 'breathiness': np.zeros((1, n), 'float32'),
        'tension': np.zeros((1, n), 'float32'), 'retake': np.ones((1, n, 2), bool), 'spk_embed': spk(n), 'steps': np.array(STEPS_VAR, 'int64')})
    f0 = (440 * 2 ** ((pitch - 69) / 12)).astype('float32')
    # OpenUtau's BREC / TENC: breathiness in dB, tension in model units (TENC 100 = +5).
    br = np.clip(br + breath_db, -96, 0)
    te = np.clip(te + tension_add, -10, 10)
    STATS.update(breath=float(np.median(br)), tension=float(np.median(te)))
    mel = S('files/acoustic.onnx').run(None, {
        'tokens': t, 'languages': lg, 'durations': ph_dur, 'f0': f0, 'tension': te.astype('float32'), 'breathiness': br.astype('float32'),
        'gender': np.full((1, n), gender, 'float32'), 'velocity': np.ones((1, n), 'float32'), 'spk_embed': spk(n),
        'depth': np.array(DEPTH, 'float32'), 'steps': np.array(STEPS_AC, 'int64')})[0]
    wav = S('dsvocoder/chiaki_vocoder_2026.12.1.onnx').run(None, {'mel': mel, 'f0': f0})[0][0]
    return start_ms / 1000, wav.astype('float32')
