"""A local stand-in for the GitHub release API used by test/update.js.

The first package download is corrupted (same size, one byte flipped) so the
app must reject it; later downloads are intact."""
import hashlib, io, json, threading, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

def package(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        for rel, data in files.items():
            z.writestr(rel, data)
    return buf.getvalue()

def serve(files, version, core, log):
    good = package(files)
    bad = bytearray(good); bad[len(bad) // 2] ^= 0xFF; bad = bytes(bad)
    manifest = json.dumps({'version': version, 'core': core, 'notes': '测试更新 ' + version,
                           'files': {k: hashlib.sha256(v).hexdigest() for k, v in files.items()},
                           'package': {'name': 'FretFlow-update.zip', 'size': len(good), 'sha256': hashlib.sha256(good).hexdigest()}},
                          ensure_ascii=False).encode('utf8')
    state = {'downloads': 0}
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            port = self.server.server_address[1]
            log.append(self.path)
            if self.path == '/latest':
                body = json.dumps({'tag_name': 'v' + version, 'html_url': 'https://github.com/aurorarain/GuitarFollower/releases/tag/v' + version,
                                   'assets': [{'name': 'FretFlow-update.json', 'browser_download_url': f'http://127.0.0.1:{port}/manifest'},
                                              {'name': 'FretFlow-update.zip', 'browser_download_url': f'http://127.0.0.1:{port}/package'}]}).encode()
            elif self.path == '/manifest':
                body = manifest
            elif self.path == '/package':
                state['downloads'] += 1
                body = bad if state['downloads'] == 1 else good
            else:
                self.send_response(404); self.end_headers(); return
            self.send_response(200)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        def log_message(self, *args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server
