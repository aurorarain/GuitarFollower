"""Run isolated web checks on a signed APK. No device, personal profiles or desktop input."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from tempfile import TemporaryDirectory
import argparse, json, shutil, subprocess, threading, time, zipfile, os

HERE=Path(__file__).resolve().parent
FLAGS=getattr(subprocess,'CREATE_NO_WINDOW',0)|getattr(subprocess,'BELOW_NORMAL_PRIORITY_CLASS',0)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def run(apk, ready, projects, results, browser):
    results.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(prefix='lite-',dir=results) as root:
        root=Path(root)
        profile=root/'profile'
        assets=root/'assets'
        web=assets/'web'
        with zipfile.ZipFile(apk) as z:
            for f in z.namelist():
                if f.startswith('assets/web/'): z.extract(f,root)
        shutil.copyfile(HERE/'selftest.html',web/'selftest.html')
        shutil.copyfile(ready,web/'ready.fretflow')
        for src in projects.glob('*.fretflow'):
            with zipfile.ZipFile(src) as z:
                inst=json.loads(z.read('score.json'))['instrument']
            assert inst in ('drums','piano','ukulele','guitar','violin')
            shutil.copyfile(src,web/(inst+'.fretflow'))
        shutil.copyfile(web/'drums.fretflow',web/'small.fretflow')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(assets)))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        proc=subprocess.Popen([str(browser),'--headless=new','--disable-gpu','--mute-audio',
            '--no-first-run','--no-default-browser-check','--disable-background-networking',
            '--disable-component-update','--disable-extensions','--disable-sync','--disable-default-apps',
            '--autoplay-policy=no-user-gesture-required','--no-proxy-server','--remote-debugging-port=0',
            '--user-data-dir='+str(profile),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=FLAGS)
        try:
            portfile=profile/'DevToolsActivePort'
            for _ in range(160):
                if portfile.is_file() and portfile.stat().st_size: break
                if proc.poll() is not None: raise RuntimeError('Headless browser exited')
                time.sleep(.1)
            port,path=portfile.read_text('utf8').splitlines()[:2]
            result=subprocess.run(['node',HERE/'mobile.mjs',str(server.server_port),port,path,results],
                timeout=120,creationflags=FLAGS,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            print(result.stdout.decode('utf8','replace'))
            if result.returncode: raise SystemExit(result.returncode)
        finally:
            server.shutdown()
            server.server_close()
            try:proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(timeout=8)
            time.sleep(.3)

if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__)
    for k in ['apk','ready','projects','results']:a.add_argument(k,type=Path)
    a.add_argument('--browser',type=Path,default=Path(os.environ.get('ProgramFiles(x86)',''))/'Microsoft/Edge/Application/msedge.exe')
    run(**vars(a.parse_args()))