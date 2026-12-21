import json, os, sys
os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
from faster_whisper import WhisperModel
src = sys.argv[1]; size = sys.argv[2] if len(sys.argv) > 2 else 'small'
m = WhisperModel(size, device='cpu', compute_type='int8', cpu_threads=4, download_root=r'D:\ai_work_space\fretflow_work\abstract\models')
import soundfile as sf, numpy as np
from scipy.signal import resample_poly
x, r = sf.read(src)
x = x.mean(1) if x.ndim > 1 else x
audio = resample_poly(x, 16000, r).astype('float32')
segs, info = m.transcribe(audio, language='zh', word_timestamps=True, vad_filter=False, beam_size=5,
                          initial_prompt='全民制作人们大家好，我是练习时长两年半的个人练习生蔡徐坤，喜欢唱、跳、rap、篮球，music！鸡你太美，baby。')
words = []
for s in segs:
    print(f'[{s.start:6.2f}-{s.end:6.2f}] {s.text}', flush=True)
    for w in s.words or []:
        words.append([round(w.start, 2), round(w.end, 2), w.word, round(w.probability, 2)])
json.dump(words, open(src + f'.{size}.words.json', 'w', encoding='utf8'), ensure_ascii=False)
for w in words:
    print(w)
