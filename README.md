# BriefGuard 1.0

[Open BriefGuard](https://www.viyontech.cv/briefguard/) · [Netlify mirror](https://briefguard.netlify.app/) · No account or demo password is required.

Each site stores its own projects in your browser. Use JSON backup and import to move between them. The company site publishes a copy of `web/` under `public/briefguard/` in company-web. Both sites use the same Netlify review function.

## Run from a clean clone

Use Git and Python 3.12. In a terminal run the following commands. On Windows you can substitute `py -3.12` for `python`. On macOS or Linux use `python3`.

```sh
git clone --branch round3/v1.0 --single-branch https://github.com/sakthiece932008-dot/BriefGaurd.git
cd BriefGaurd
python -m http.server 8765 --bind 127.0.0.1 --directory web
```

Open http://127.0.0.1:8765/ and stop the server with Ctrl+C when finished. The dashboard should show Guided samples. Serving only web/ runs the three upgrades locally without a model, npm or API keys. A 404 for the optional /api/workspace probe on this simple server selects browser storage. Use the live link for hosted AI. The root HTML file is an older regression fixture.

1. Choose **Vague website**, select **Analyse request**, then **Clarify**.
2. Enter **INR 25000** and **30 Dec 2026**. Review all answers and apply changes.
3. Inspect **Readiness & risks** and compare the original and updated snapshots in **Versions**. Restore the original and verify a new revision appears.
4. Edit the brief, save a version and refresh. Reopen the project. In **Export centre**, download JSON and import a copy in Settings.

## Optional Windows AI setup

Run these commands from the cloned repository in PowerShell with Python 3.12 x64. With an extracted portable release, copy its model and runtime directories beside launcher.py. Otherwise obtain the GGUF and runtime ZIP from MODEL_URL and RUNTIME_URL in build_portable.py. Verify both SHA-256 values with Get-FileHash before use. Place the GGUF in model and extract all native files together with llama-server.exe directly under runtime.

```powershell
py -3.12 -m venv .buildenv
.\.buildenv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\Run-BriefGuard.bat
```

If port 8765 is occupied, use another available port in both the static server command and URL. The Windows launcher selects its own ports.

The production Netlify site offers an optional hosted review under Analyse. Review with AI sends the original request and applied answers (up to 5,000 characters) through Netlify AI Gateway to GPT-4.1 mini. It omits the edited brief, project name and other projects. Avoid sensitive data. The server uses Netlify runtime credentials, no-store responses and a per-IP limit of five requests per minute. The team free credit allowance is finite. Browser rules remain the default. Run node --test test_hosted.mjs for the gateway contract tests. A static file upload alone does not deploy the function.

Team Viyon Tech / CodeEncoders India 2026

## Windows portable edition

Extract the entire ZIP to a writable directory on a Windows x64 PC. Start BriefGuard.exe and wait for the browser. Keep the console open. Stop with Ctrl+C. Keep _internal, model, runtime and licenses beside the executable. No separate Python, Ollama or hosted API key is needed.

Select New project and paste a request in English. Browser rules appear first. Review any proposed Qwen changes before applying. Clarify one or more decisions, check the source records and resolve conflicts. Eligibility for a readiness score depends on the supplied evidence. It cannot guarantee feasibility. Save a version before changing a draft. Restoring a version creates a new snapshot. Export JSON for backup. Import it through Settings.

The desktop edition stores a private workspace and one previous save under %LOCALAPPDATA%\BriefGuard\projects.db. Storage and exports are unencrypted. Avoid sensitive data on shared computers. Temporary session prevents new workspace saves until reload. Exports still contain client text. The browser edition runs local rules and stores data in the current site profile. Clearing site data can remove projects. Always export before switching profiles or machines.

## Source and checks

The app entry point is web/index.html via launcher.py. The root index.html is the unchanged Round 2 regression fixture. Netlify publishes web/ and deploys netlify/functions/review.mjs from the linked repository. See NOTICE.md.

Use Python 3.12 x64 in .buildenv here or in the parent directory with requirements.txt, requirements-dev.txt and PyInstaller. Node runs rule checks. For a source launch keep the model and runtime directories alongside launcher.py or in release-dist/BriefGuard here or in its parent. Use Run-BriefGuard.bat. Verify-BriefGuard.bat runs the original live tests. Run python -m unittest test_llm test_release test_live_regression test_additional_regressions test_conflict_guard test_storage, node test.js and node test_workspace.js. Install Playwright separately for browser checks. Set CHROMIUM_PATH to Chrome, PYTHONUTF8=1 and BG_EVIDENCE to an existing empty output directory. Run python test_browser.py, python qa.py static and python qa.py source. Tests use synthetic data.

Build-Portable.bat requires a preverified downloads directory here or one level up with the model, runtime ZIP and Qwen-LICENSE.txt and llama-LICENSE.txt. See build_portable.py for pinned hashes and upstream locations. Use a fresh checkout and a separate empty BG_OUTPUT folder. The builder checks cached assets, unit tests, browser asset hashes, actual bundled inference and all seven live cases before creating the ZIP.
