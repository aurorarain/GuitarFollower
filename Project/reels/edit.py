"""Cut one vertical practice reel: captured app frames + title cards + soundtrack.

Usage: edit.py <instrument>[,<instrument>...]
Writes <work>/<instrument>/<name>.mp4 and a contact sheet; the frames are the
untouched WebView2 captures from shoot.py, the cards are drawn here.
"""
import json, os, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FF = ROOT / '弦境便携版' / 'FretFlow' / 'bin' / 'ffmpeg.exe'
PROBE = Path(r'D:\TestForAI\Tools\ffprobe.exe')
WORK = Path(os.environ.get('FRETFLOW_REEL_WORK', r'D:\ai_work_space\fretflow_work\reels'))
FONT = r'C:\Windows\Fonts\NotoSansSC-VF.ttf'
W, H, FPS, INTRO, OUTRO = 1080, 1920, 30, 2.0, 2.0
LOW = 0x4000
REELS = {
    'piano': dict(name='钢琴跟练 · City of Stars', tag='钢琴 · 双手跟练', title='City of Stars', sub='爱乐之城 · 短视频热歌 · 钢琴完整版',
                  line='88 BPM  ·  B 小调  ·  卷帘谱 + 指法', color=(169, 200, 255)),
    'ukulele': dict(name="尤克里里跟练 · Can't Help Falling in Love", tag='尤克里里 · 指弹跟练', title="Can't Help\nFalling in Love",
                    sub='情不自禁爱上你 · 尤克里里指弹版', line='120 BPM  ·  F 大调 3/4  ·  四线谱 + 分解和弦', color=(143, 227, 196)),
    'violin': dict(name='小提琴跟练 · My Heart Will Go On', tag='小提琴 · 连弓跟练', title='My Heart\nWill Go On', sub='泰坦尼克号主题曲 · 小提琴版',
                   line='100 BPM  ·  G 大调  ·  指位谱 + 简谱 + 弓法', color=(245, 173, 125)),
}

def font(size, weight='Bold'):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f

def centered(d, y, text, f, fill, spacing=10):
    box = d.multiline_textbbox((0, 0), text, font=f, spacing=spacing, align='center')
    d.multiline_text(((W - (box[2] - box[0])) / 2, y), text, font=f, fill=fill, spacing=spacing, align='center')
    return y + box[3] - box[1]

def intro(spec, path):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    shade = Image.new('L', (1, H))
    for y in range(H):
        shade.putpixel((0, y), int(238 * max(0, min(1, 1.6 - y / 800))))
    im.paste((10, 12, 18, 255), (0, 0, W, H), shade.resize((W, H)))
    d = ImageDraw.Draw(im)
    c = spec['color']
    tag = font(38, 'Bold')
    tb = d.textbbox((0, 0), spec['tag'], font=tag)
    tw = tb[2] - tb[0] + 56
    d.rounded_rectangle(((W - tw) / 2, 250, (W + tw) / 2, 318), 34, outline=c + (255,), width=3, fill=c + (30,))
    d.text(((W - tw) / 2 + 28, 262), spec['tag'], font=tag, fill=c + (255,))
    y = centered(d, 370, spec['title'], font(104 if '\n' not in spec['title'] else 84, 'Black'), (255, 248, 236, 255), 14)
    y = centered(d, y + 52, spec['sub'], font(40, 'Medium'), (225, 222, 214, 255))
    centered(d, y + 40, spec['line'], font(32, 'Regular'), c + (255,))
    im.save(path)

def outro(spec, path):
    im = Image.new('RGBA', (W, H), (8, 10, 14, 228))
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((140, 560, 940, 1160), fill=spec['color'] + (60,))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(120)))
    d = ImageDraw.Draw(im)
    y = centered(d, 640, '弦境  FretFlow', font(96, 'Black'), (255, 246, 230, 255))
    y = centered(d, y + 46, '吉他  ·  钢琴  ·  小提琴  ·  尤克里里', font(42, 'Bold'), spec['color'] + (255,))
    y = centered(d, y + 40, '导入音视频，本机扒谱，跟着指板和琴键练', font(36, 'Medium'), (222, 220, 214, 255))
    centered(d, 1540, '练习改编 · 非原曲录音 · AI 辅助制作', font(30, 'Regular'), (170, 172, 178, 255))
    im.save(path)

def run(args):
    subprocess.run([str(a) for a in args], check=True, creationflags=LOW)

def probe(path):
    return json.loads(subprocess.check_output([str(PROBE), '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path)]))

def cut(inst):
    spec = REELS[inst]
    folder = WORK / inst
    info = json.loads((folder / 'track.json').read_text('utf8'))
    total = round((INTRO + info['doc']['duration'] + OUTRO) * FPS)
    missing = [k for k in range(total) if not (folder / 'frames' / f'f{k:05}.jpg').is_file()]
    if missing:
        raise SystemExit(f'{inst}: {len(missing)} frames missing, first {missing[0]}')
    intro(spec, folder / 'intro.png')
    outro(spec, folder / 'outro.png')
    end = INTRO + info['doc']['duration']
    silent = folder / 'silent.mp4'
    graph = (f"[1:v]format=rgba,fade=t=out:st={INTRO - .45:.2f}:d=0.55:alpha=1[i];"
             f"[2:v]format=rgba,fade=t=in:st={end + .1:.3f}:d=0.5:alpha=1[o];"
             f"[0:v][i]overlay=enable='lt(t,{INTRO + .2:.2f})'[a];[a][o]overlay=enable='gte(t,{end + .1:.3f})',"
             "scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p[v]")
    run([FF, '-nostdin', '-v', 'error', '-y', '-framerate', FPS, '-i', folder / 'frames' / 'f%05d.jpg',
         '-loop', 1, '-framerate', FPS, '-i', folder / 'intro.png', '-loop', 1, '-framerate', FPS, '-i', folder / 'outro.png',
         '-filter_complex', graph, '-map', '[v]', '-frames:v', total, '-c:v', 'libx264', '-preset', 'medium', '-crf', 18,
         '-threads', 3, '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', silent])
    master = folder / (spec['name'] + '.mp4')
    run([FF, '-nostdin', '-v', 'error', '-y', '-i', silent, '-i', folder / 'mix.wav', '-map', '0:v:0', '-map', '1:a:0',
         '-map_metadata', '-1', '-map_chapters', '-1', '-c:v', 'copy',
         '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad', '-t', f'{total / FPS:.6f}', '-ac', 2, '-c:a', 'aac', '-b:a', '224k',
         '-metadata', 'title=' + spec['name'], '-movflags', '+faststart', master])
    meta = probe(master)
    v = next(s for s in meta['streams'] if s['codec_type'] == 'video')
    a = next(s for s in meta['streams'] if s['codec_type'] == 'audio')
    report = dict(file=str(master), streams=len(meta['streams']), size=[v['width'], v['height']], fps=v['avg_frame_rate'],
                  frames=int(v['nb_frames']), expected=total, seconds=float(meta['format']['duration']), audio=[a['codec_name'], a['sample_rate'], a['channels']])
    (folder / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), 'utf8')
    print(json.dumps(report, ensure_ascii=False))
    assert report['frames'] == total and report['streams'] == 2

if __name__ == '__main__':
    for inst in sys.argv[1].split(','):
        cut(inst)
