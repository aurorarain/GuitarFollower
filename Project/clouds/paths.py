"""Shared paths. All intermediate work stays in FRETFLOW_REEL_WORK."""
import sys,os,json,subprocess as sp, shutil,math
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=Path(os.environ.get("FRETFLOW_ROOT",HERE.parents[1] if HERE.parent.name=='Project' else r'D:\TestForAI\作品\002-弦境')).resolve()
P=Path(os.environ.get("FRETFLOW_REEL_WORK",r'D:\ai_work_space\fretflow_work\pop-film'))
P.mkdir(parents=True,exist_ok=True)
PORT=ROOT/'弦境便携版'
APP=PORT/'FretFlow'
PRO=ROOT/'Project'
FF=APP/'bin/ffmpeg.exe'
TOOL=Path(os.environ.get('CINEMA_BIN',r'D:\TestForAI\Tools'))
PROBE=TOOL/'ffprobe.exe'
SRC=HERE/'assets' if (HERE/'assets').exists() else P.parent/'songbie-film'
PY=Path(sys.executable)
def read(f):return json.loads(Path(f).read_text('utf-8-sig'))
def save(f,o): Path(f).write_text(json.dumps(o,ensure_ascii=False,indent=2),encoding='utf-8')
def run(*args,**kw):return sp.run([str(a) for a in args],check=True,**kw)
def ff(*args,**kw):return run(FF,'-nostdin','-hide_banner','-loglevel','error','-y',*args,**kw)
def probe(f):return json.loads(sp.check_output([PROBE,'-v','error','-show_streams','-show_format','-show_chapters','-of','json',f],encoding='utf8'))
def desktop(path,js,audio,width=1760,height=1232,record=True):
    iso=P/'isolate'
    os.environ['FRETFLOW_PORTABLE']=str(iso)
    os.environ['FRETFLOW_WORK']=str(P)
    sys.path.insert(0,str(PRO/'test'))
    import run as qa
    if not (iso/'FretFlow').exists():shutil.copytree(APP,iso/'FretFlow')
    if not qa.EXE.exists():qa.compile_tests()
    path.mkdir(parents=True,exist_ok=True)
    if record:(path/'record.flag').touch()
    (path/'offline.flag').touch()
    (path/'pick.txt').write_text(Path(audio).resolve().as_posix(),encoding='utf8')
    return qa.launch(path,js,width,height,record)
