"""Vocal stem (HTDemucs 6s index 3) of the song part, CPU, 4 threads."""
import numpy as np, onnxruntime as ort, subprocess, wave
FF = r'D:\TestForAI\作品\002-弦境\弦境便携版\FretFlow\bin\ffmpeg.exe'
SRC = r'D:\ai_work_space\fretflow_work\abstract\src\orig.m4a'
raw = subprocess.run([FF, '-v', 'error', '-i', SRC, '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout
x = np.frombuffer(raw, '<f4').reshape(-1, 2)
o = ort.SessionOptions(); o.intra_op_num_threads = 4; o.inter_op_num_threads = 1; o.log_severity_level = 3
net = ort.InferenceSession(r'D:\TestForAI\作品\002-弦境\弦境便携版\FretFlow\models\guitar.onnx', o, providers=['CPUExecutionProvider'])
CH = 343980; ov = CH // 5; st = CH - ov
out = np.zeros_like(x)
fade = (.5 - .5 * np.cos(np.linspace(0, np.pi, ov)))[:, None].astype('float32')
n = len(x); i = 0
while True:
    a = i * st; b = min(n, a + CH)
    buf = np.zeros((1, 2, CH), 'float32'); buf[0, :, :b - a] = x[a:b].T
    v = net.run(['stems'], {'mix': buf})[0][0, 3, :, :b - a].T
    if i:
        k = min(ov, b - a); v[:k] = v[:k] * fade[:k] + out[a:a + k] * (1 - fade[:k])
    out[a:b] = v
    print('chunk', i, flush=True)
    if b >= n: break
    i += 1
pcm=(np.clip(out,-1,1)*32767).astype('<i2')
w=wave.open(r'D:\ai_work_space\fretflow_work\abstract\src\vocals.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(44100);w.writeframes(pcm.tobytes());w.close()
