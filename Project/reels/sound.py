"""Render a reel's soundtrack from the captured track with FretFlow's own samples.

The envelopes, sample choice, strum spread and string choking copy web/audio.js,
so the video sounds like the app's demonstration playback. Instrument only.
Usage: sound.py <instrument>   (reads <work>/<instrument>/track.json)
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
APP = ROOT / '弦境便携版' / 'FretFlow'
FF = APP / 'bin' / 'ffmpeg.exe'
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\reels'))
RATE = 44100
INTRO, OUTRO = 2.0, 2.0
EVEN = list(range(40, 89, 2))
BANKS = {
    'steel': ('steel', EVEN, 4.4, 'pluck', 1), 'nylon': ('nylon', EVEN, 4.4, 'pluck', 1),
    'uke': ('nylon', EVEN, 2.6, 'pluck', .92),
    'piano': ('piano', [36,38,40,41,43,45,47,48,50,52,53,55,57,59,60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,86,88,89,91,93,95,96], 4.6, 'piano', .82),
    'violin': ('violin', [57,60,64,67,69,72,76,79,81,84,88,91,93,96], 5.4, 'bow', .62),
}
OPEN = {'guitar': [0,64,59,55,50,45,40], 'ukulele': [0,69,64,60,67], 'violin': [0,76,69,62,55], 'piano': [0]}
LOW = 0x4000

def decode(path):
    raw = subprocess.run([str(FF), '-nostdin', '-v', 'error', '-threads', '1', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, stdout=subprocess.PIPE, creationflags=LOW).stdout
    return np.frombuffer(raw, dtype='<f4').astype(np.float64)

def target(t, start, value, tau):
    """Web Audio setTargetAtTime from the current value toward `value`."""
    return value + (start - value) * np.exp(-np.maximum(t, 0) / tau)

def render(inst, info=None, intro=None, seconds=None):
    """With `info`, `intro` and `seconds` given, return the unnormalized stereo
    part (for mixing several instruments); otherwise write <work>/<inst>/mix.wav."""
    raw = seconds is not None
    info = info or json.loads((WORK / inst / 'track.json').read_text('utf8'))
    INTRO_ = INTRO if intro is None else intro
    doc, track, tone = info['doc'], info['track'], info['tone']
    folder, keys, max_sus, shape, bank_gain = BANKS[tone]
    cache = {}
    def sample(k):
        if k not in cache:
            cache[k] = decode(APP / 'web' / 'assets' / folder / f'{k}.mp3')
        return cache[k]
    total = int((seconds if raw else INTRO_ + doc['duration'] + OUTRO + 1) * RATE)
    out = np.zeros(total)
    ringing = {}
    voices = []
    for e in track:
        notes = e['notes']
        sweep = e['tech'] in ('↑', '↓')
        if sweep:
            notes = sorted(notes, key=lambda n: n['s'] if e['tech'] == '↑' else -n['s'])
        energy = 1.7 / np.sqrt(max(1, len(notes) * .7))
        for j, n in enumerate(notes):
            p = n['k'] if n.get('k') is not None else OPEN[inst][n['s']] + n['f'] + doc['capo']
            ln = .078 if e['tech'] == '×' else (n.get('d') or 1.15)
            strength = .76 if e['tech'] in ('H', 'P') else 1
            low = (n.get('s') or 0) >= 5 or n.get('h') == 'L'
            gain = energy * (.91 if low else 1) * strength * bank_gain * (n.get('v') if n.get('v') is not None else 1)
            at = INTRO_ + e['t'] + j * (.014 if sweep else .003)
            string = n['s'] if n.get('s') is not None else n['k'] + 200
            voices.append([p, at, ln, gain, string])
    voices.sort(key=lambda v: v[1])
    for p, at, ln, gain, string in voices:
        key = min(keys, key=lambda k: (abs(k - p), -k))
        src = sample(key)
        rate = 2 ** ((p - key) / 12)
        sus = float(np.clip(ln, .08, max_sus))
        tail = {'pluck': .15, 'piano': .7, 'bow': .2}[shape]
        n = int((sus + tail) * RATE)
        t = np.arange(n) / RATE
        if shape == 'bow' and sus > .42:
            # Vibrato of ±11 cents at 11 Hz after .3 s, as linearRamp steps in the app.
            cents = np.where(t > .3, 11 * np.sin(2 * np.pi * 5.5 * (t - .3)), 0)
            pos = np.cumsum(rate * 2 ** (cents / 1200))
        else:
            pos = np.arange(n) * rate
        wave = np.interp(pos, np.arange(len(src)), src, right=0)
        if shape == 'pluck':
            env = np.where(t < .002, gain * t / .002, gain)
            hold = sus * .78
            fall = np.clip((t - hold) / max(1e-3, sus + .076 - hold), 0, 1)
            env = np.where(t > hold, gain * (.0001 / gain) ** fall, env)
        elif shape == 'piano':
            stop = max(.12, sus)
            env = np.where(t < .05, gain, target(t - .05, gain, gain * .55, .9))
            at_stop = target(stop - .05, gain, gain * .55, .9)
            env = np.where(t > stop, target(t - stop, at_stop, .0001, .11), env)
        else:
            rise = min(.09, sus * .3)
            hold = max(rise + .09, sus - .05)
            env = np.interp(t, [0, rise, rise + .08, hold], [.0001, gain * .72, gain, gain])
            fall = np.clip((t - hold) / max(1e-3, sus + .16 - hold), 0, 1)
            env = np.where(t > hold, gain * (.0001 / gain) ** fall, env)
        # A new attack on the same string chokes the ringing note (12 ms).
        last = ringing.get(string)
        if last is not None and last[0] <= at < last[1]:
            a0, a1 = int(last[0] * RATE), int(at * RATE)
            cut = out[a1:a1 + int(.08 * RATE)]
            seg = last[2][a1 - a0:a1 - a0 + len(cut)]
            if len(seg):
                k = np.exp(-np.arange(len(seg)) / RATE / .012)
                out[a1:a1 + len(seg)] -= seg * (1 - k)
                rest = last[2][a1 - a0 + len(seg):]
                out[a1 + len(seg):a1 + len(seg) + len(rest)] -= rest[:max(0, total - a1 - len(seg))]
        voice = wave * env
        i0 = int(at * RATE)
        if i0 >= total:
            continue
        end = min(total, i0 + n)
        out[i0:end] += voice[:end - i0]
        ringing[string] = (at, at + sus, voice)
    # Room: the app's convolver, decaying noise of .63 s, mixed at 18 %.
    rng = np.random.default_rng(13493)
    ir_len = int(RATE * .63)
    ir = (2 * rng.random(ir_len) - 1) * (1 - np.arange(ir_len) / ir_len) ** 3.9
    from scipy.signal import fftconvolve
    wet = fftconvolve(out, ir)[:total] * .18
    left = out + wet
    ir2 = (2 * rng.random(ir_len) - 1) * (1 - np.arange(ir_len) / ir_len) ** 3.9
    right = out + fftconvolve(out, ir2)[:total] * .18
    mix = np.stack([left, right], 1)
    if raw:
        return mix
    end = int((INTRO_ + doc['duration'] + OUTRO) * RATE)
    mix = mix[:end]
    fade = int(.8 * RATE)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
    mix /= max(1e-6, np.abs(mix).max()) / .89
    dest = WORK / inst / 'mix.wav'
    sf.write(dest, mix.astype('float32'), RATE, subtype='FLOAT')
    print(inst, 'voices', len(voices), 'seconds', round(end / RATE, 2), dest)
    return dest

if __name__ == '__main__':
    for inst in sys.argv[1].split(','):
        render(inst)
