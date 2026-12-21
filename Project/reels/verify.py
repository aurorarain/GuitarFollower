"""Verify delivered reels: two streams, strictly increasing DTS per stream,
full decode without errors, loudness and true peak; write checks/reels.json
and film-sha256.txt for the delivery folder given as the first argument."""
import hashlib, json, re, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
FF = HERE.parents[1] / '弦境便携版' / 'FretFlow' / 'bin' / 'ffmpeg.exe'
PROBE = r'D:\TestForAI\Tools\ffprobe.exe'
LOW = 0x4000
out = Path(sys.argv[1])
rows = []
for movie in sorted(out.glob('*.mp4')):
    meta = json.loads(subprocess.check_output([PROBE, '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(movie)]))
    packets = subprocess.check_output([PROBE, '-v', 'error', '-show_entries', 'packet=stream_index,dts', '-of', 'csv=p=0', str(movie)], text=True)
    last, count, ok = {}, {}, True
    for line in packets.split():
        i, dts = line.split(',')[:2]
        if dts == 'N/A':
            continue
        dts = int(dts)
        if i in last and dts <= last[i]:
            ok = False
        last[i] = dts
        count[i] = count.get(i, 0) + 1
    dec = subprocess.run([str(FF), '-hide_banner', '-nostats', '-v', 'error', '-xerror', '-i', str(movie), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                         capture_output=True, text=True, encoding='utf8', errors='replace', creationflags=LOW)
    full = subprocess.run([str(FF), '-hide_banner', '-nostats', '-i', str(movie), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                          capture_output=True, text=True, encoding='utf8', errors='replace', creationflags=LOW).stderr
    loud = re.findall(r'I:\s+(-?[\d.]+) LUFS', full)
    peak = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', full)
    v = next(s for s in meta['streams'] if s['codec_type'] == 'video')
    row = dict(file=movie.name, streams=len(meta['streams']), size=[v['width'], v['height']], fps=v['avg_frame_rate'], frames=int(v['nb_frames']),
               seconds=round(float(meta['format']['duration']), 3), packets=count, dts_increasing=ok, decode_errors=dec.stderr.strip()[:300],
               lufs=float(loud[-1]) if loud else None, true_peak=float(peak[-1]) if peak else None,
               sha256=hashlib.sha256(movie.read_bytes()).hexdigest(), bytes=movie.stat().st_size)
    assert row['streams'] == 2 and ok and not row['decode_errors'], row
    rows.append(row)
    print(json.dumps(row, ensure_ascii=False))
(HERE / 'checks').mkdir(exist_ok=True)
(HERE / 'checks' / f'reels-{out.name}.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), 'utf8')
(out / 'film-sha256.txt').write_text(''.join(f"{r['sha256']}  {r['file']}\n" for r in rows), 'utf8')
