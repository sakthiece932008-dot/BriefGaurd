"""Build on Windows x64. Requires Python and internet on the builder only."""
import hashlib, os, platform, shutil, subprocess, sys, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'downloads'; CACHE.mkdir(exist_ok=True)
MODEL='Qwen_Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
MODEL_URL='https://huggingface.co/bartowski/Qwen_Qwen3-4B-Instruct-2507-GGUF/resolve/main/'+MODEL
MODEL_SHA='2fde00ce69dd4899c70d020845e2638353015bba0fdf161b3eb965f2bca4464e'
RUNTIME='llama-b13043-bin-win-cpu-x64.zip'
RUNTIME_URL='https://github.com/ggml-org/llama.cpp/releases/download/b13043/'+RUNTIME
RUNTIME_SHA='cda6bd83045242f4d1490bc7ff7bf44720db61e71175d23a67c7a86cc5d57886'
def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def download(url,name,sha=None):
    dst=CACHE/name
    if dst.exists() and (sha is None or digest(dst)==sha): return dst
    part=dst.with_suffix(dst.suffix+'.part')
    print('Downloading',name,flush=True)
    subprocess.run(['curl.exe','--fail','--location','--retry','5','--retry-delay','3','--continue-at','-','--output',str(part),url],check=True)
    if sha and digest(part)!=sha: raise RuntimeError(f'SHA256 mismatch: {name}; inspect the partial file before retrying.')
    part.replace(dst); return dst
def main():
    if platform.system()!='Windows' or platform.machine().lower() not in ('amd64','x86_64'): raise SystemExit('Build on Windows x64.')
    model=download(MODEL_URL,MODEL,MODEL_SHA); runtime=download(RUNTIME_URL,RUNTIME,RUNTIME_SHA)
    model_license=download('https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/resolve/main/LICENSE','Qwen-LICENSE.txt')
    runtime_license=download('https://raw.githubusercontent.com/ggml-org/llama.cpp/b13043/LICENSE','llama-LICENSE.txt')
    subprocess.run([sys.executable,'-m','unittest','-v','test_llm','test_release','test_live_regression','test_additional_regressions'],cwd=ROOT,check=True)
    if shutil.which('node'): subprocess.run(['node','test.js'],cwd=ROOT,check=True)
    subprocess.run([sys.executable,'-m','PyInstaller','--noconfirm','--clean','--onedir','--distpath',str(ROOT/'release-dist'),'--workpath',str(ROOT/'release-build'),'--name','BriefGuard','--add-data','index.html;.','--collect-all','uvicorn','--collect-all','fastapi','--collect-all','pydantic','launcher.py'],cwd=ROOT,check=True)
    out=ROOT/'release-dist'/'BriefGuard'; (out/'model').mkdir(); (out/'runtime').mkdir(); (out/'licenses').mkdir()
    shutil.copy2(model,out/'model'/MODEL)
    with zipfile.ZipFile(runtime) as z: z.extractall(out/'runtime')
    matches=list((out/'runtime').rglob('llama-server.exe'))
    if len(matches)!=1: raise RuntimeError('Expected one llama-server.exe')
    if matches[0].parent != out/'runtime':
        for file in matches[0].parent.iterdir(): shutil.move(str(file),out/'runtime'/file.name)
    for f in (model_license,runtime_license): shutil.copy2(f,out/'licenses'/f.name)
    for name in ('README.md','NOTICE.md'): shutil.copy2(ROOT/name,out/name)
    (out/'asset-manifest.txt').write_text(f'{MODEL_URL}\nSHA256 {MODEL_SHA}\n{RUNTIME_URL}\nSHA256 {RUNTIME_SHA}\n',encoding='utf-8')
    # Fail closed: never create final archive before successful actual model inference.
    subprocess.run([str(out/'BriefGuard.exe'),'--self-test'],cwd=out,check=True,timeout=1500)
    dest=ROOT/'BriefGuard_v0.8_Portable_Windows_x64.zip'; temp=dest.with_suffix('.zip.part')
    with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_STORED,allowZip64=True) as z:
        for f in out.rglob('*'):
            if f.is_file(): z.write(f,Path('BriefGuard')/f.relative_to(out))
    temp.replace(dest); print('Created:',dest,flush=True)
if __name__=='__main__': main()
