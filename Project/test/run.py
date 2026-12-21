"""Run desktop checks against isolated WebView2 profiles or capture the practice chapter."""
import json,os,shutil,subprocess,sys,datetime,uuid
from pathlib import Path
T=Path(__file__).resolve().parent
S=T.parent
ROOT=Path(os.environ.get('FRETFLOW_PORTABLE',S.parent/'弦境便携版')).resolve()
APP=ROOT/'FretFlow'
EXE=ROOT/'StudioQA.exe'
WORK=Path(os.environ.get('FRETFLOW_WORK','D:/ai_work_space/fretflow_work')).resolve()
FOLDER=WORK/('suite-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'-'+uuid.uuid4().hex[:4])
VIDEO=ROOT/'练习素材'/'木吉他片段.mp4'
DATA=ROOT/'练习素材'/'01 晚风来信.mp3'
def compile_tests():
    subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',S/'build.ps1','-PortableRoot',ROOT,'-QA'],check=True)
def launch(folder,script,w=2560,h=1440,record=False):
    folder.mkdir(exist_ok=True,parents=True)
    js=(T/'webview.js').read_text('utf8').replace('//BODY',script)
    (folder/'test.js').write_text(js,encoding='utf8')
    old=folder/'result.json'
    if old.exists():old.rename(folder/('previous-'+uuid.uuid4().hex[:6]+'.json'))
    proc=subprocess.run([EXE,folder,str(w),str(h)],cwd=WORK,timeout=7200 if record else 180,check=True)
    results=json.loads((folder/'result.json').read_text('utf8'))
    log=folder/'sandbox/studio.log'
    if log.exists() and log.stat().st_size:
        raise AssertionError(log.read_text('utf8')[-1200:])
    if 'Error:' in json.dumps(results) or not results:raise AssertionError(results[-1:])
    print('PASS',folder.name,len(results),'items',flush=True)
    return results
def ai_test(folder):
    sys.path.insert(0,str(T))
    import mock_ai
    folder.mkdir(exist_ok=True,parents=True)
    log=folder/'requests.ndjson'
    server=mock_ai.serve(log)
    try:res=test('ai',folder,{'@PORT@':str(server.server_address[1])})
    finally:server.shutdown()
    reqs=[json.loads(l) for l in log.read_text('utf8').splitlines()]
    assert len(reqs)==1 and reqs[0]['path']=='/v1/chat/completions' and reqs[0]['auth']=='Bearer sk-fretflow-test-123',reqs
    body=reqs[0]['body'];sent=json.dumps(body,ensure_ascii=False)
    assert body['model']=='mock-model' and 'mp3' not in sent and 'base64' not in sent
    stored=(folder/'sandbox'/'ai.dat').read_bytes()
    assert b'sk-fretflow-test-123' not in stored and len(stored)>40
    res.append('AI 请求只含谱面文字，密钥加密保存')
    return res
def test(name,folder=None,sub=None,w=2560,h=1440):
    folder=folder or FOLDER/name
    folder.mkdir(exist_ok=True,parents=True)
    body=(T/(name+'.js')).read_text('utf8')
    media=folder/'晚风来信.mp3'
    if name=='flow':shutil.copyfile(DATA,media)
    body=body.replace('@VIDEO@',VIDEO.as_posix()).replace('@MEDIA@',media.as_posix()).replace('@BUNDLE@',media.with_suffix('.fretflow').as_posix())
    if sub:
        for a,b in sub.items():body=body.replace(a,b)
    if name in ('offline','resume','wide'):(folder/(name+'.flag')).touch()
    (folder/'pick.txt').write_text(VIDEO.as_posix(),encoding='utf8')
    return launch(folder,body,w,h)
def capture():
    folder=WORK/os.environ.get('FRETFLOW_TAKE','take03')
    if any(folder.glob('s????.png')):raise FileExistsError('Select a fresh take name through FRETFLOW_TAKE.')
    folder.mkdir(exist_ok=True,parents=True)
    for s in ['record','offline']:(folder/(s+'.flag')).touch()
    (folder/'pick.txt').write_text(VIDEO.as_posix(),encoding='utf8')
    report=launch(folder,(S/'film'/'capture.js').read_text('utf8'),1920,1080,True)
    assert report[-1]['f']==1350 and report[1]['notes']==114 and report[2]['loop']==[18,21]
def suite():
    FOLDER.mkdir(exist_ok=True,parents=True)
    print('Work:',FOLDER,flush=True)
    tests={'fingerings':json.loads(subprocess.check_output(['node',T/'fingerings.mjs',ROOT],cwd=T).decode('utf8'))}
    for name in ('ballad','flow','resume','editor','ear','offline','layout','wide','instruments'):
        folder=FOLDER/('flow' if name=='resume' else name)
        tests[name]=test(name,folder)
    tests['ai']=ai_test(FOLDER/'ai')
    for mode in ('strum','finger','lead','evening'):
        study=0 if mode=='evening' else 3
        tests['print-'+mode]=test('export',FOLDER/('print-'+mode),dict(MODE=json.dumps(mode if study else 'finger'),STUDY=str(study)))
    for name,rows in tests.items():
        if isinstance(rows,list):tests[name]=[v for v in rows if not isinstance(v,dict) or 'id' not in v]
    (FOLDER/'summary.json').write_text(json.dumps(tests,ensure_ascii=False,indent=2),encoding='utf8')
    print('All desktop checks passed',flush=True)
if __name__=='__main__':
    WORK.mkdir(exist_ok=True,parents=True)
    compile_tests()
    try:
        if '--capture' in sys.argv:capture()
        else:suite()
    finally:
        if EXE.is_file():EXE.unlink()
