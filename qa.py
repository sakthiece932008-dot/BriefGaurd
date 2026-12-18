"""Exercise isolated projects in Chrome. Never open a real user database."""
import os, sys, tempfile, time, subprocess, json, zipfile, threading, http.server, functools, re
from pathlib import Path
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

out=Path(os.environ['BG_EVIDENCE'])
kind=sys.argv[1]
errors=[]
def run(url):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'])
        page=browser.new_page(viewport={'width':1366,'height':860},accept_downloads=True)
        page.set_default_timeout(9000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.on('request',lambda r:errors.append('External network') if not r.url.startswith((url,'blob:','data:')) else None)
        page.goto(url)
        def click(action):page.locator('[data-do="'+action+'"]').first.click()
        def tab(i):page.locator(f'nav [data-i="{i}"]').click()
        def shot(name):page.screenshot(path=out/(kind+'-'+name+'.png'),full_page=True)
        def waitsave():page.locator('#save',has_text='Saved').wait_for()
        def content():return page.locator('#view').inner_text()
        def check(flag,label):
            if not flag:raise AssertionError(label+' '+content()[:700])
            print('PASS',label,flush=True)
        try:
            click('new')
            page.fill('#name','Studio launch')
            page.fill('#raw','Build a website with login. Deadline ASAP.')
            if kind=='static':check(page.input_value('#mode')=='rules','Rules-only mode')
            else:check(page.input_value('#mode')=='hybrid','Local hybrid mode')
            start=time.monotonic()
            click('create')
            check('login' in content(),'Immediate requirements')
            tab(5);page.fill('#brief','Edited brief ₹25000 — 🛠')
            if kind!='static':
                page.locator('[data-do=apply]').wait_for(timeout=480000)
                print('Live browser seconds',round(time.monotonic()-start,2),flush=True)
                click('apply')
                check('Local Qwen' in content(),'Actual Qwen response')
                check('Edited brief' in page.input_value('#brief'),'AI protects draft')
            tab(2)
            page.fill('[data-answer=budget]','Budget INR 25000')
            page.fill('[data-answer=deadline]','30 Dec 2026')
            click('all');click('apply')
            check('INR 25000' in content(),'Bulk answers')
            if kind!='static':
                tab(1)
                page.locator('[data-do=apply]').wait_for(timeout=480000)
                click('apply')
                check('Local Qwen' in content() and 'INR 25000' in content(),'Live reanalysis with answers')
                click('refine')
                page.locator('[data-do=apply]').wait_for(timeout=2500)
                click('dismiss')
                check('Local Qwen' in content(),'Cached review')
            tab(3);shot('risks')
            check('30 Dec 2026' in content(),'Risk update')
            tab(2)
            page.locator('summary').first.click()
            page.fill('[data-answer=features]','No login. Include payments.')
            page.locator('[data-do=answer][data-i=features]').click()
            click('apply')
            check('Conflict' in content(),'Conflicting answer')
            page.locator('[data-do=resolve]').last.click();click('apply')
            tab(5)
            check('Edited brief' in page.input_value('#brief'),'Manual draft retained')
            check('payments' in content() and 'login' not in content(),'Deliverable exclusion')
            tab(4)
            page.select_option('#left','0')
            check('Contradiction' in content(),'Cross-version contradiction')
            shot('history')
            count=page.locator('[data-do=restore]').count()
            page.locator('[data-do=restore]').last.click()
            check(page.locator('[data-do=restore]').count()==count+1,'Append-only restore')
            waitsave();page.reload();tab(4)
            check(page.locator('[data-do=restore]').count()==count+1,'Reload history')
            page.locator('[data-do=restore]').nth(1).click()
            tab(6)
            for i,suffix in enumerate(['pdf','docx','txt','json']):
                with page.expect_download() as d:page.locator('[data-do=download]').nth(i).click()
                f=out/(kind+'-sample.'+suffix);d.value.save_as(f)
                if i==0:
                    raw=f.read_bytes()
                    check(raw.startswith(b'%PDF-1.4') and raw[int(raw.split(b'startxref\n')[1].splitlines()[0]):].startswith(b'xref'),'PDF structure')
                elif i==1:
                    with zipfile.ZipFile(f) as z:
                        check(not z.testzip() and 'Edited brief' in ''.join(ElementTree.fromstring(z.read('word/document.xml')).itertext()),'DOCX XML and CRC')
                elif i==2:check('Edited brief' in f.read_text('utf8'),'TXT content')
                else:check(len(json.loads(f.read_text('utf8'))['project']['versions'])==count+2,'JSON history')
            tab(7)
            page.set_input_files('#import',dict(name='bad.json',mimeType='application/json',buffer=b'{"__proto__":{}}'))
            page.wait_for_selector('#alert:not(:empty)')
            check('Unsafe' in page.inner_text('#alert'),'Unsafe import blocked')
            page.set_input_files('#import',f)
            page.wait_for_selector('#search')
            check('(imported)' in content().lower(),'Import copy')
            page.fill('#search','INR');check(page.locator('.evidence:visible').count()==1 and 'INR' in page.locator('.evidence:visible').inner_text(),'Search')
            tab(0);shot('dashboard');click('theme')
            page.set_viewport_size({'width':375,'height':812})
            for i in range(8):
                tab(i);check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'Mobile section '+str(i))
                if i==3:shot('mobile')
            waitsave()
            if kind=='static':
                page.set_viewport_size({'width':1280,'height':850})
                tab(0);click('sample');click('create');tab(2)
                page.fill('[data-answer=budget]','INR 25000')
                page.fill('[data-answer=deadline]','30 Dec 2026')
                page.locator('[data-do=answer][data-i=budget]').click()
                click('apply')
                check(page.input_value('[data-answer=deadline]')=='30 Dec 2026','Single submission preserves another draft')
                click('all');click('apply');tab(4)
                click('version')
                size=page.locator('[data-do=restore]').count()
                click('version')
                check(page.locator('[data-do=restore]').count()==size,'Repeated save is idempotent')
                waitsave();page.reload();tab(4)
                check(page.locator('[data-do=restore]').count()==size,'Sample revision history survives refresh')
                page.keyboard.press('Alt+n')
                page.fill('#raw','   ')
                click('create')
                check('5–15,000' in page.inner_text('#alert'),'Empty request blocked')
                page.fill('#raw','Build a device. Bluetooth control is required. Bluetooth connectivity is not allowed. 🛠')
                click('create')
                check('Conflict' in content(),'Bluetooth exclusion in browser')
                tab(5)
                check('Edited brief' not in page.input_value('#brief'),'Separate project isolation')
                tab(7)
                page.set_input_files('#import',dict(name='large.json',mimeType='application/json',buffer=b' ' * 11000001))
                page.wait_for_selector('#alert:not(:empty)')
                check('11 MB' in page.inner_text('#alert'),'Oversized import rejected')
                waitsave()
                page.evaluate("() => {Storage.prototype.setItem=()=>{throw Error('quota exceeded')}}")
                click('theme');page.wait_for_selector('#alert:not(:empty)')
                check('quota' in page.inner_text('#alert'),'Storage failure visible')
            check(not errors,'No browser errors or outside requests')
        except Exception:
            print('Errors',errors,page.inner_text('#alert'),flush=True)
            shot('failure')
            raise
        finally:browser.close()

if kind=='static':
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory='web')) as srv:
        worker=threading.Thread(target=srv.serve_forever)
        worker.start()
        try:run('http://127.0.0.1:'+str(srv.server_port))
        finally:
            srv.shutdown()
            worker.join()
else:
    with tempfile.TemporaryDirectory() as temp:
        env=dict(os.environ,BRIEFGUARD_HEADLESS='1',BRIEFGUARD_DB=temp+'/isolated.sqlite')
        cmd=['cmd.exe','/c','Run-BriefGuard.bat'] if kind=='source' else [sys.argv[2]]
        proc=subprocess.Popen(cmd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
        try:
            for line in proc.stdout:
                print(line,flush=True)
                hit=re.search(r'http://127.0.0.1:\d+',line)
                if hit:run(hit.group());break
            else:raise RuntimeError('Startup failed')
        finally:
            if proc.poll() is None:subprocess.run(['taskkill','/T','/F','/PID',str(proc.pid)],check=True)

