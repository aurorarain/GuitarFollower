"""Create a fresh 90-second master using the shipped GLB and demonstration MP4.
Choose a new FRETFLOW_WORK to keep an independent set of intermediates.
"""
from pathlib import Path
import os,sys,subprocess,datetime,shutil
P=Path(__file__).resolve().parent
ROOT=P.parents[1]
work=Path(os.environ.get('FRETFLOW_WORK','D:/ai_work_space/fretflow_work')).resolve()
out=work/'production'
def run(script,*args):
    subprocess.run([sys.executable,'-B','-X','utf8',script,*args],env=env,cwd=work,check=True)
if __name__=='__main__':
    work.mkdir(parents=True,exist_ok=True);out.mkdir(exist_ok=True)
    env=os.environ.copy()
    env['FRETFLOW_WORK']=str(work)
    env['FRETFLOW_TAKE']=env.get('FRETFLOW_TAKE','take-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S'))
    if '--model' in sys.argv:run(P.parent/'model'/'build_neck.py')
    run(P/'music.py')
    run(P/'edit.py','--render',*(['--force'] if '--force' in sys.argv else []))
    if not (work/env['FRETFLOW_TAKE']/'result.json').is_file():run(P.parent/'test'/'run.py','--capture')
    run(P/'edit.py','--practice')
    run(P/'mix.py')
    run(P/'edit.py','--join')
    run(P/'cover.py')
    run(P/'verify.py')
    check=Path.home()/'.agents/skills/sculta-cinema/scripts/cinema.py'
    video=ROOT/'Film'/'弦境 · 从建模到跟弹.mp4'
    if check.is_file():run(check,'check',video,'--frames','2700')
    else:subprocess.run([ROOT/'弦境便携版/FretFlow/bin/ffmpeg.exe','-nostdin','-v','error','-xerror','-i',video,'-f','null','-'],check=True)
