"""Run the previous release's updater on an isolated copy. No desktop window is created.

Use the public source checkout (with tags), the old Windows ZIP and the current
release folder. By default only the loopback server is used. --live uses the
previous client's real public GitHub endpoint after publication.
"""
import argparse, hashlib, http.server, json, os, subprocess, tempfile, threading, zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
MAIN = r'''
using System;
using System.IO;
class Exercise {
    static void Main(string[] args) {
        string home=Path.Combine(Path.GetDirectoryName(Updater.Root),"profile");
        if(Updater.LocalVersion().ToString()!=args[0])throw new Exception("Wrong base release");
        Updater.Plan plan=null;
        var answer=Updater.Check(p=>plan=p).GetAwaiter().GetResult();
        if(plan==null||plan.Version!=args[1]||plan.PackageSha!=args[2]||plan.Changed.Count==0)
            throw new Exception("Unexpected update: "+answer);
        int progress=0;
        Updater.Download(plan,home,p=>progress=p).GetAwaiter().GetResult();
        if(progress!=100||Updater.LocalVersion().ToString()!=args[0])throw new Exception("Staging failed");
        Updater.Apply(home);
        if(Updater.LocalVersion().ToString()!=args[1])throw new Exception("Apply failed");
        Updater.Plan again=null;
        Updater.Check(p=>again=p).GetAwaiter().GetResult();
        if(again!=null)throw new Exception("Update offered twice");
        Console.WriteLine("Applied "+plan.Changed.Count+" changes");
    }
}
'''
def digest(stream):
    with stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def serve(release, version):
    names = ['FretFlow-update.json','FretFlow-update.zip']
    class Server(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            name = self.path[1:]
            if name == 'latest':
                url = 'http://127.0.0.1:%s/' % self.server.server_port
                data = json.dumps(dict(tag_name='v'+version,assets=[
                    dict(name=n,browser_download_url=url+n) for n in names])).encode()
            elif name in names:
                data = (release/name).read_bytes()
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type','application/zip' if name.endswith('.zip') else 'application/json; charset=utf-8')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        def log_message(self,*args):pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server

def test(args,work):
    release=args.release.resolve()
    info=json.loads((release/'FretFlow-update.json').read_text('utf8'))
    new=info['version']
    package=info['package']['sha256']
    assert digest((release/'FretFlow-update.zip').open('rb'))==package
    with zipfile.ZipFile(args.old) as z:
        old=json.loads(z.read('弦境便携版/FretFlow/release.json'))
        assert old['core']==info['core']
        z.extractall(work)
    prev=old['version']
    assert tuple(map(int,prev.split('.')))<tuple(map(int,new.split('.')))
    src=subprocess.check_output(['git','show',f'v{prev}:Project/desktop/Updater.cs'],cwd=REPO)
    (work/'Updater.cs').write_bytes(src)
    (work/'Exercise.cs').write_text(MAIN,'utf8')
    port=work/'弦境便携版'
    exe=port/'Exercise.exe'
    flags=subprocess.CREATE_NO_WINDOW | subprocess.BELOW_NORMAL_PRIORITY_CLASS
    compiler=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    subprocess.run([compiler,'/nologo','/codepage:65001','/target:exe','/platform:x64','/define:QA',
        '/r:System.Web.Extensions.dll','/r:System.Net.Http.dll','/r:System.IO.Compression.dll',
        '/r:System.IO.Compression.FileSystem.dll','/out:'+str(exe),'Updater.cs','Exercise.cs'],
        cwd=work,creationflags=flags,check=True)
    env=os.environ.copy()
    env.pop('FRETFLOW_UPDATE_API',None)
    server=None
    if not args.live:
        server=serve(release,new)
        env['FRETFLOW_UPDATE_API']=f'http://127.0.0.1:{server.server_port}/latest'
    try:
        subprocess.run([exe,prev,new,package],cwd=work,env=env,creationflags=flags,check=True,timeout=950)
    finally:
        if server:
            server.shutdown()
            server.server_close()
        exe.unlink(missing_ok=True)
    upd=work/'profile/Update'
    result=json.loads((upd/'applied.json').read_text('utf8'))
    assert result['version']==new and result['from']==prev
    assert not (upd/'pending.json').exists() and not (upd/'failed.txt').exists()
    backed=[p for p in (upd/'backup').rglob('*') if p.is_file()]
    assert backed
    with zipfile.ZipFile(args.old) as z:
        for p in backed:
            assert p.read_bytes()==z.read('弦境便携版/'+p.relative_to(upd/'backup').as_posix())
    with zipfile.ZipFile(release/f'FretFlow-{new}-Windows-x64-Portable.zip') as z:
        expected={i.filename for i in z.infolist() if not i.is_dir()}
        actual={f.relative_to(work).as_posix() for f in port.rglob('*') if f.is_file()}
        assert expected==actual, sorted(expected ^ actual)
        for name in expected:
            assert digest(z.open(name))==digest((work/name).open('rb')),name
    result.update(verifiedFiles=len(expected),backedUp=len(backed),source='GitHub' if args.live else 'loopback',
                  updateSHA256=package)
    print(json.dumps(result,ensure_ascii=False))
    if args.report:args.report.write_text(json.dumps(result,indent=2)+'\n','utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old',type=Path)
    parser.add_argument('release',type=Path)
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--report',type=Path)
    args=parser.parse_args()
    root=Path(os.environ.get('FRETFLOW_WORK',tempfile.gettempdir()))
    root.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='旧版 升级-',dir=root) as tmp:
        test(args,Path(tmp))
