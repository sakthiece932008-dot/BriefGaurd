# BriefGuard 1.0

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
