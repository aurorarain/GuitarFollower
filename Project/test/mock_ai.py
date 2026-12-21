"""A one-endpoint OpenAI-compatible mock for test/ai.js. Records each request."""
import json, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPLY = {'key': 'Em', 'chords': [[0, 'Em'], [3.2, 'C'], [6.4, 'G']], 'drop': [], 'summary': '测试：调性改为 E 小调。'}

def serve(log: Path, port=0):
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
            with log.open('a', encoding='utf8') as f:
                f.write(json.dumps({'path': self.path, 'auth': self.headers.get('Authorization'), 'body': json.loads(body)}, ensure_ascii=False) + '\n')
            out = json.dumps({'choices': [{'message': {'role': 'assistant', 'content': json.dumps(REPLY, ensure_ascii=False)}}]}, ensure_ascii=False).encode('utf8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(out)))
            self.end_headers()
            self.wfile.write(out)
        def log_message(self, *args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server
