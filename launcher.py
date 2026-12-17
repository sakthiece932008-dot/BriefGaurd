"""Start a bundled llama.cpp child process and local BriefGuard web server."""
import os, sys, socket, subprocess, time, json, threading, webbrowser
from pathlib import Path
from urllib.request import urlopen

def port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); return s.getsockname()[1]

def main():
    root=Path(sys.executable).resolve().parent if getattr(sys,'frozen',False) else Path(__file__).resolve().parent
    # Source mode reuses already-built model and native assets; no executable rebuild.
    if not getattr(sys,'frozen',False) and not (root/'model').is_dir():
        root=next((p for p in (root/'dist'/'BriefGuard',root/'release-dist'/'BriefGuard',root.parent/'release-dist'/'BriefGuard') if (p/'runtime'/'llama-server.exe').is_file() and (p/'model'/'Qwen_Qwen3-4B-Instruct-2507-Q4_K_M.gguf').is_file()),root)
    model=root/'model'/'Qwen_Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
    server=root/'runtime'/'llama-server.exe'
    for path in (model,server):
        if not path.is_file(): raise FileNotFoundError(f'Missing bundled asset: {path}')
    lp=port(); wp=port(); os.environ['BRIEFGUARD_LLM_PORT']=str(lp)
    from app import app, analyze_llm
    import uvicorn
    # Log outside the application package, not the client request. Disable server logs for inference.
    threads=max(1,min(os.cpu_count() or 2,int(os.environ.get('BRIEFGUARD_THREADS',str(max(1,min(8,(os.cpu_count() or 2)//2)))))))
    with open(os.devnull,'wb') as sink:
        proc=subprocess.Popen([str(server),'-m',str(model),'--host','127.0.0.1','--port',str(lp),'-c','16384','-np','1','-ngl','0','-t',str(threads),'-tb',str(threads),'--alias',os.environ.get('BRIEFGUARD_MODEL','Qwen3-4B-Instruct-2507-Q4_K_M')],cwd=server.parent,stdout=sink,stderr=sink)
        try:
            print('Loading embedded model...',flush=True)
            deadline=time.monotonic()+180
            while time.monotonic()<deadline:
                if proc.poll() is not None: raise RuntimeError('Native runtime exited. Check CPU support and Windows runtime dependencies.')
                try:
                    with urlopen(f'http://127.0.0.1:{lp}/health',timeout=2) as r:
                        if json.load(r).get('status')=='ok': break
                except Exception: pass
                time.sleep(1)
            else: raise RuntimeError('Model failed to become ready')
            if '--verify-suite' in sys.argv:
                from live_checks import run_live_suite
                run_live_suite(analyze_llm)
                return
            if '--self-test' in sys.argv:
                result=analyze_llm('Build a dashboard. The deadline is ASAP. The budget is INR 5000.',mode='hybrid')
                # Only the fixed synthetic test request is printed, never client data.
                print('Live self-test result:', json.dumps(result, ensure_ascii=True), flush=True)
                dashboard=any(x['key'] in ('scope','features') and 'dashboard' in x['evidence'].lower() for x in result['confirmed'])
                budget=any(x['key']=='budget' and '5000' in x['evidence'] for x in result['confirmed'])
                vague=any(x['key']=='deadline' and 'asap' in x['evidence'].lower() for x in result['unclear'])
                false_deadline=any(x['key']=='deadline' and 'asap' in x['evidence'].lower() for x in result['confirmed'])
                if result['engine']!='llm' or not dashboard or not budget or not vague or false_deadline:
                    raise RuntimeError(f'Live smoke test failed: dashboard={dashboard}, budget={budget}, unclear_deadline={vague}, incorrectly_confirmed_deadline={false_deadline}')
                # Regression test from the observed UI failure, with actual model inference.
                sample='I need a modern e-commerce website for my clothing business with product listings, customer login and online payments. My budget is INR 25000. The website should be mobile-friendly and completed quickly. I will provide the product images.'
                r=analyze_llm(sample,mode='hybrid')
                actual=' '.join(x['evidence'].lower() for x in r['confirmed'])
                expected=['e-commerce website','product listings','customer login','online payments','mobile-friendly','25000','provide the product images']
                missing=[x for x in expected if x not in actual]
                checklist=' '.join(r['deliverables']).lower()
                assert r['engine']=='llm' and not missing and all(x in checklist for x in expected[:4]), f'Atomic live regression failed: missing={missing}; deliverables={checklist}'
                assert any('modern' in x['evidence'].lower() for x in r['unclear']) and any('quickly' in x['evidence'].lower() for x in r['unclear']), 'Vague design/deadline regression failed'
                print(f'Live atomic regression passed ({r["elapsed_seconds"]} s).',flush=True)
                print('Live inference smoke test passed.',flush=True)
                from live_checks import run_live_suite
                run_live_suite(analyze_llm)
                return
            url=f'http://127.0.0.1:{wp}'
            def open_when_ready():
                for _ in range(100):
                    try:
                        with urlopen(url,timeout=1) as r:
                            if r.status==200:
                                if not os.getenv("BRIEFGUARD_HEADLESS"): webbrowser.open(url)
                                return
                    except Exception: time.sleep(.2)
            threading.Thread(target=open_when_ready,daemon=True).start()
            print(f'BriefGuard running at {url}. Keep this window open; Ctrl+C to stop.',flush=True)
            uvicorn.run(app,host='127.0.0.1',port=wp,access_log=False,log_level='warning')
        finally:
            proc.terminate()
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait()
if __name__=='__main__': main()

