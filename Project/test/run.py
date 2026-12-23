"""Run desktop checks against isolated WebView2 profiles or capture the practice chapter."""
import json,os,shutil,subprocess,sys,datetime,uuid,zipfile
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
def update_test(folder):
    """In-app update against mock_update.py on a hard-linked copy of the package:
    the launcher must rename files aside, so the originals keep their content."""
    global EXE
    sys.path.insert(0,str(T))
    import mock_update
    iso=folder/'update-iso'/'弦境便携版'
    for f in ROOT.rglob('*'):
        if f.is_file() and f.name!='StudioQA.exe':
            d=iso/f.relative_to(ROOT);d.parent.mkdir(parents=True,exist_ok=True);os.link(f,d)
    rel=iso/'FretFlow'/'release.json'
    rel.unlink(missing_ok=True);rel.write_text(json.dumps({'version':'2.1.0','core':'test-core'}),'utf8')
    guide=(ROOT/'使用说明.txt').read_bytes()
    files={'FretFlow/web/update-probe.txt':'2.1.1 更新已生效'.encode('utf8'),'使用说明.txt':guide+'\r\n测试更新 2.1.1\r\n'.encode('utf8'),
           'FretFlow/release.json':json.dumps({'version':'2.1.1','core':'test-core'}).encode(),
           'FretFlow/web/index.html':(ROOT/'FretFlow/web/index.html').read_bytes()}
    log=[]
    server=mock_update.serve(files,'2.1.1','test-core',log)
    os.environ['FRETFLOW_UPDATE_API']=f'http://127.0.0.1:{server.server_address[1]}/latest'
    old=EXE;EXE=iso/'StudioQA.exe'
    try:
        subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',S/'build.ps1','-PortableRoot',iso,'-QA'],check=True)
        body=(T/'update.js').read_text('utf8')
        folder.mkdir(parents=True,exist_ok=True)
        first=launch(folder,body.replace('@STEP@','1'),1600,1000)
        upd=folder/'sandbox'/'Update'
        assert (upd/'pending.json').is_file() and log.count('/package')==2,log
        assert not (iso/'FretFlow/web/update-probe.txt').exists(),'applied too early'
        second=launch(folder,body.replace('@STEP@','2'),1600,1000)
        assert (iso/'FretFlow/web/update-probe.txt').read_text('utf8')=='2.1.1 更新已生效'
        assert (iso/'使用说明.txt').read_bytes().endswith('测试更新 2.1.1\r\n'.encode('utf8'))
        assert (ROOT/'使用说明.txt').read_bytes()==guide,'original file was written through'
        assert (upd/'backup'/'使用说明.txt').read_bytes()==guide and not (upd/'pending.json').exists()
        assert json.loads(rel.read_text('utf8'))['version']=='2.1.1'
        assert not list(iso.rglob('*.ffold-*')),'renamed files left behind'
        return first+second+['更新只替换变化的文件，原文件备份，硬链接原件未被改写']
    finally:
        EXE=old;server.shutdown();os.environ.pop('FRETFLOW_UPDATE_API',None)
        shutil.rmtree(iso.parent,ignore_errors=True)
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
    for name in ('ballad','flow','resume','editor','ear','offline','layout','wide','instruments','drums'):
        folder=FOLDER/('flow' if name=='resume' else name)
        tests[name]=test(name,folder)
    tests['percussion']=json.loads(subprocess.check_output(['node',T/'percussion.mjs',ROOT],cwd=T).decode('utf8'))
    if os.environ.get('FRETFLOW_PAW_PROJECTS'):
        paths={}
        for f in Path(os.environ['FRETFLOW_PAW_PROJECTS']).glob('*.fretflow'):
            with zipfile.ZipFile(f) as z:
                paths[json.loads(z.read('score.json'))['instrument']]=f.resolve().as_posix()
        assert set(paths)=={'drums','guitar','ukulele','violin','piano'}
        audio=Path(os.environ['FRETFLOW_PAW_AUDIO']).resolve()
        assert audio.is_file()
        tests['paw-import']=test('paw-import',sub={'@PROJECTS@':json.dumps(paths),'@AUDIO@':json.dumps(audio.as_posix())})
    tests['ai']=ai_test(FOLDER/'ai')
    tests['update']=update_test(FOLDER/'update')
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
