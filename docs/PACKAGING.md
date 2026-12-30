# Serein 0.2.0 Windows preview

The x64 build uses Tauri 2 and WebView2. It embeds compiled frontend assets. End users can double-click the extracted executable directly. The app needs no running development server or terminal. Setup is an unsigned, current-user NSIS installer. Its Evergreen bootstrapper may need network access to install a missing WebView2 runtime.

## Reproduce locally

Start in the repository root on Windows with PowerShell 7, Node.js 26, Rust stable, Clippy and Visual Studio C++ Build Tools. Run each step separately and stop on errors. Install dependencies with `npm ci` on a fresh checkout.

```powershell
git status -sb
npm test
npm run test:native
& ./scripts/with-msvc.ps1 -Executable cargo -ExecutableArguments @('clippy','--manifest-path','src-tauri/Cargo.toml','--all-targets','--','-D','warnings')
& ./scripts/with-msvc.ps1 -Executable cargo -ExecutableArguments @('test','--manifest-path','src-tauri/Cargo.toml','--test','benchmark','--','--ignored','--nocapture')
npm run build:release
npm run package:preview
npm run verify:release
pwsh -NoProfile -File scripts/measure-preview.ps1 -Control
pwsh -NoProfile -File scripts/measure-preview.ps1
pwsh -NoProfile -File scripts/measure-preview.ps1 -Smoke
npm run build
node scripts/offline-demo.mjs
npm run preview -- --port 4178 --strictPort
```

The last command serves the web demo for QA. Stop it afterward. The native build uses the same `dist/` directory, so always rebuild the static web assets afterward. The standalone HTML is generated separately with a script hash and restricted Content Security Policy.

## Local outputs

| File under `artifacts/` | Contents |
| --- | --- |
| `Serein-0.2.0-Windows-x64-Setup.exe` | Copy of the NSIS bundle |
| `Serein-0.2.0-Windows-x64-Portable.zip` | `Serein.exe` and `PORTABLE-README.txt` |
| `SHA256SUMS.txt` | SHA-256 checksums for Setup and ZIP |
| `Serein Demo.html` | Standalone sample workspace |

`verify:release` checks product metadata, installer identity, install scope, bootstrapper settings and archive entries. It compares the executable hash in the ZIP to the release build and reads the PE32+ optional headers of both. Each must use subsystem 2 (Windows GUI). The desktop and portable builds share preferences under `%APPDATA%\io.serein.desktop`. See [storage and recovery](../README.md#work-with-a-folder) before moving or clearing a cache.

## Test isolation

Use a dedicated Windows test profile with no existing Serein settings or grants. The measurement harness refuses active instances, existing settings and grants, and requires an empty snippets directory for smoke. It creates a unique temporary WebView2 profile and 1,000 generated Markdown files. Only the smoke run enables a temporary local WebView2 test endpoint. It grants access to an unmarked fixture copy and moves generated settings and the test snippet into the temporary test directory on exit. Keep test results private.

The harness launches the extracted executable with `Start-Process`, counts console and Windows Terminal window-show events during launch, checks CRLF hashes and modification times, and requests a normal window close. Smoke additionally exercises snippet loading and disk refresh, Safe Mode, conflict detection, search, tasks, version bytes, restore as a copy and link traversal. Run on a quiet desktop because opening another terminal can trigger the window monitor.

## Measurements

| Measurement | 0.1.0 / fac0ad8 | 0.2.0 |
| --- | ---: | ---: |
| Release executable | 14.02 MiB | 6.42 MiB |
| Static JS entry | 882.43 kB | 292.38 kB |
| Rebuild 1,000 notes | 1,366 ms | 112 ms |
| Rebuild 10,000 notes | 32,456 ms | 1,043 ms |
| Unchanged sync (1k / 10k) | 14 / 60 ms | 7 / 80 ms |
| Search median (1k / 10k) | 4.164 / 3.438 ms | 3.091 / 3.551 ms |
| Search p95 (1k / 10k) | 5.130 / 4.350 ms | 4.034 / 4.135 ms |
| First window | 1242 ms | 1255 ms |
| Database growth | 3977 ms | 2365 ms |
| Host working set | 29.6 MiB | 27 MiB |
| WebView2 working sets | 395.5 MiB | 363.4 MiB |

The final rebuild times were 12.2× and 31.1× faster than the measured control. At 10k the unchanged sync took 20 ms longer and median search increased by 0.113 ms. Results varied between trials. Earlier development builds on this machine took 123–155 ms and 1,087–2,751 ms to rebuild. Treat the speedups as observations on these fixtures. The candidate loads another 278.53 kB of CodeMirror and 283.82 kB of editor JavaScript when needed.

The benchmark and three final smoke launches showed zero terminal windows and returned exit code 0 with zero test WebViews remaining. The old control showed one console and rewrote the idle CRLF file. The candidate preserved its exact hash and write timestamp during idle and after close. On the unmarked smoke copy, the saved version and restored copy matched the original CRLF content. The packaged smoke run used the same executable as the ZIP and release build, SHA-256 `C1817945EDFD3EFECE7674EDF3A948B1B2AFF46E0106C459DE22A8DDC1321D9F`.

### Method

- These are single sequential measurements on the same Windows machine with no competing project builds or tests. They describe this run and can vary with disk cache, antivirus, WebView2 state and scheduling.
- The ignored debug Rust test generates 1,000 then 10,000 small Markdown notes. It records the rebuild interval, an unchanged sync and 21 searches for `needle-999` with a result limit of 10. The control used `git archive fac0ad8` to extract unmodified `search.rs`, `vault.rs` and `recovery.rs` into a local test crate with the original lockfile, the same dependencies for those modules and the same benchmark test. The candidate ran directly from `src-tauri`. SQLite bulk changes now share an immediate transaction with WAL, normal synchronization, cached statements and bounded parallel file processing. Serein orders database access per index in the desktop process. A six-worker regression test exercises overlapping watcher, sync, search and backlink requests. Earlier builds could report a locked database during restore and refresh.
- The Windows control uses the original portable executable in `artifacts/baseline-fac0ad8/Serein.exe`. The new build uses the extracted ZIP payload. Launch timing measures first main window handle and first observation of an index database larger than 64 KiB. A separate read verifies 1,000 indexed notes after four seconds. The earlier 8.24 s observation included launch through a database write. It cannot serve as a direct Rust rebuild baseline.
- RAM uses the host working set plus a separate sum of WebView2 working sets restricted to the temporary profile. Shared memory may be counted more than once. Bundle sizes use decimal kB for the static web entry. CodeMirror and the editor load separately when an editor opens. Entry size alone overstates savings for sessions that edit a note.

## Remaining Windows checks

Run install, upgrade and uninstall in a clean VM and compare fixture hashes before and after. Check the native folder picker, a real second volume, and display scaling at 100%, 125% and 150%. The forced cross-volume test covers verified copy, collisions and source removal on a single drive. Cross-volume transfers can leave duplicates after interruption. The copy fallback verifies file contents and skips links. It does not preserve all filesystem metadata.

The local workflow syntax check does not execute GitHub Actions. The release workflow targets a draft on version tags. Uploading, tagging, publication and signing are separate operations.
