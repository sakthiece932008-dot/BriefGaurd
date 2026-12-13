"""Optional Chromium browser regression suite; LLM API is simulated, no model used."""
import json, os, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
import app, test_release

root=Path(__file__).parent
text=test_release.SAMPLE
items=[test_release.row('budget','₹25,000'),test_release.row('features','product listings, customer login and online payments','u'),test_release.row('design','modern','u'),test_release.row('design','mobile-friendly','u'),test_release.row('deadline','completed quickly','u'),test_release.row('content','I will provide the product images','u')]
result=test_release.analyze(text,items,['scope','pages','acceptance'])
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    ctx=browser.new_context(permissions=['clipboard-read','clipboard-write'],accept_downloads=True,viewport={'width':1280,'height':900})
    page=ctx.new_page(); errors=[];page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.evaluate("""() => {window.calls=0;window.failAI=false;window.held=[];window.clip='';Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.clip=t},readText:async()=>window.clip}});Object.defineProperty(window,'isSecureContext',{value:true});window.fetch=async url=>{if(url==='/api/health')return {ok:true,json:async()=>({ready:true,model:'test',message:'Model available'})};window.calls++;if(window.failAI)return {ok:false};return new Promise(resolve=>window.held.push(resolve));};}""")
    page.set_content((root/'index.html').read_text())
    page.locator('#analyse').click();assert 'at least' in page.locator('#error').inner_text()
    page.locator('#request').fill(text);page.locator('#request').press('Control+Enter')
    page.wait_for_function("document.querySelector('#mode').textContent.includes('Preliminary')")
    assert page.locator('#result').is_visible();assert page.locator('#analyse').is_disabled()
    page.locator('#brief').fill('MANUAL EDIT');page.wait_for_timeout(100)
    page.wait_for_function('window.held.length===1');page.evaluate('(r)=>window.held.shift()({ok:true,json:async()=>r})',result)
    page.locator('#applyAI').wait_for(state='visible');assert page.locator('#brief').input_value()=='MANUAL EDIT'
    page.on('dialog',lambda d:d.accept());page.locator('#applyAI').click();assert page.locator('#nc').inner_text()=='7';assert page.locator('#nu').inner_text()=='2'
    page.get_by_role('button',name='Show evidence').first.click();assert page.locator('#source mark').count()==1
    page.locator('#checklist input').first.check();assert '[x]' in page.locator('#brief').input_value()
    page.locator('#brief').fill('FINAL MANUAL EDIT');page.locator('#copyBrief').click();page.wait_for_function("document.querySelector('#status').textContent.includes('Copied')");assert page.evaluate('navigator.clipboard.readText()')=='FINAL MANUAL EDIT'
    page.locator('#copyQuestions').click();assert 'payment gateway' in page.evaluate('navigator.clipboard.readText()')
    with page.expect_download() as d:page.locator('#download').click()
    assert d.value.suggested_filename=='BriefGuard_draft.txt';assert Path(d.value.path()).read_text()=='FINAL MANUAL EDIT'
    page.locator('#restore').click();assert 'FINAL MANUAL EDIT' not in page.locator('#brief').input_value()
    page.locator('#analyse').click();assert page.evaluate("window.calls")==1;assert 'Reused previous' in page.locator('#connection').inner_text()
    page.locator('#request').fill('Build a dashboard.');assert page.locator('#stale').is_visible()
    page.evaluate("window.failAI=true");page.locator('#analyse').click();page.wait_for_function("document.querySelector('#error').textContent.includes('AI analysis failed')");assert 'Preliminary' in page.locator('#mode').inner_text()
    page.locator('#reset').click();assert page.locator('#result').is_hidden();assert page.locator('#request').input_value()==''
    page.locator('[data-sample="conflict"]').click();page.locator('#engine').select_option('rules');page.locator('#analyse').click();assert 'Rules only' in page.locator('#mode').inner_text();assert 'conflict' in page.locator('#groups').inner_text().lower()
    page.set_viewport_size({'width':375,'height':812});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    browser.close()
print('PASS browser: validation, preview, manual edits, apply, evidence, checklist, copy, export, restore, cache, stale warning, failure, reset, sample, offline rules, mobile width')
