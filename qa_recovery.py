from playwright.sync_api import sync_playwright
import os,json,threading,sys,tempfile,subprocess
from pathlib import Path
from zipfile import ZipFile
sys.path.insert(0,str(Path.cwd()))
import uvicorn
from launcher import port
from app import app
from fastapi.testclient import TestClient
out=Path(os.environ['BG_OUTPUT'])
ev=out/'Test_Evidence'
for filename,prefix in [('Source','web/'),('Netlify','')]:
    with ZipFile(out/f'BriefGuard_v1.0_{filename}.zip') as archive:
        for f in Path('web').iterdir():
            assert archive.read(prefix+f.name).decode().replace('\r\n','\n')==f.read_text('utf8')
        print('PASS',filename,'web assets match working files')
with tempfile.TemporaryDirectory() as temp:
    os.environ['BRIEFGUARD_DB']=str(Path(temp)/'isolated.db')
    endpoint=port()
    url='http://127.0.0.1:'+str(endpoint)
    srv=uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=endpoint,log_level='error'))
    thread=threading.Thread(target=srv.run,daemon=True)
    thread.start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'])
            t=b.new_page()
            t.set_default_timeout(8000)
            t.route('**/api/health',lambda r:r.fulfill(json=dict(ready=True)))
            t.route('**/api/analyze',lambda r:r.fulfill(status=503,json=dict(detail='simulated')))
            t.goto(url)
            def click(k):t.locator('[data-do="'+k+'"]').first.click()
            def tab(n):t.locator(f'nav [data-i="{n}"]').click()
            click('new')
            t.fill('#raw','Build a website with login. 🛠 <img src=x onerror=alert(1)>')
            click('create')
            t.locator('#alert',has_text='failed').wait_for()
            assert t.locator('img').count()==0
            print('PASS markup displayed inertly and model failure surfaced')
            tab(5);t.fill('#brief','Analyst note')
            tab(2);t.fill('[data-answer=budget]','INR 18000')
            click('all');click('apply')
            t.locator('#alert',has_text='failed').wait_for()
            assert 'INR 18000' in t.locator('#view').inner_text()
            tab(5);assert t.input_value('#brief')=='Analyst note'
            print('PASS failed AI reanalysis retains manual draft and answer')
            t.locator('#save',has_text='Saved').wait_for()
            tab(7);t.check('#private')
            tab(5);t.fill('#brief','Temporary')
            t.reload();tab(5);assert t.input_value('#brief')=='Analyst note'
            print('PASS temporary edits discarded on reload')
            b.close()
    finally:
        srv.should_exit=True
        thread.join(10)
    subprocess.run([sys.executable,'-B','-c',"import storage; p=storage.load()['data']['projects'][0];assert p['work']['brief']=='Analyst note' and len(p['versions'])==2 and p['work']['answers'][0]['text']=='INR 18000'"],check=True)
    print('PASS separate Python process reads stored project, versions, brief and answer')
    with TestClient(app) as client:
        assert client.put('/api/workspace',headers={'content-type':'application/json'},content=b' '*12000001).status_code==413
        print('PASS oversized API payload refused')

