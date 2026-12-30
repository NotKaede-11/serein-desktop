# Serein 0.2.0

**Early experimental technical preview for Windows.** Serein is a local-first Markdown workspace built with Rust, Tauri 2, React and CodeMirror 6. It explores how to keep notes editable in any text editor while adding full-text search, backlinks and recovery. No account or hosted service is required.

Try the **standalone Web Demo** with sample notes, or open a **copy** of a real Markdown folder on desktop. Keep your daily notes in your existing workflow while you evaluate the prototype.

## What changed in 0.2.0

| Windows measurement | 0.1.0 | 0.2.0 |
| --- | ---: | ---: |
| Release executable | 14.02 MiB | **6.42 MiB** |
| Initial web JavaScript entry | 882.43 kB | **292.38 kB** |
| SQLite FTS5 rebuild, 10,000 generated notes | 32.46 s | **1.04 s** |

The **31× faster rebuild** came from a local debug benchmark on the same Windows machine. The Rust indexer batches writes in one transaction, reuses prepared statements and reads files in parallel. Median search time at 10,000 notes went from 3.44 to 3.55 ms. The editor loads another 562 kB of JavaScript on demand. See [measurements, variability and test method](docs/PACKAGING.md#measurements).

- **CRLF-safe atomic saves.** Opening a Windows note leaves its bytes and modification time unchanged. Edits preserve CRLF line endings. Saves check the disk revision and flag conflicts.
- **Terminal-free launch.** Double-click the Windows executable. The release and portable binaries both use the Windows GUI subsystem. Three consecutive packaged smoke runs opened zero terminal windows and exited cleanly.
- **Obsidian-style CSS snippets.** Edit and toggle local styles in Settings. Changes apply live. Press **Ctrl+Alt+Shift+S** for Safe Mode if a snippet hides the controls.

![Serein with a sample Markdown notebook](docs/screenshots/demo-workspace.png)

## Current Limitations

- **Experimental workflow.** The editor, graph, tasks and layout controls are still evolving. Serein has limited feature depth compared with a daily driver like Obsidian. Use one window per folder and keep independent backups.
- **Desktop focus.** The native target is Windows x64 with WebView2. The Web Demo uses an in-memory sample notebook. Reloading discards note edits.
- **Unsigned builds.** Windows may show a reputation warning. Clean-machine installation, upgrades, removal and high-DPI behavior still need testing.
- **Storage coverage.** Automated tests used disposable folders. The packaged smoke test used a preapproved copy. Manual folder-picker testing and a transfer between physical drives remain open.

## Open without a terminal

- **Portable** — extract `Serein-0.2.0-Windows-x64-Portable.zip` and double-click **Serein.exe**. Keep the extracted folder. You can pin the executable to Start.
- **Setup** — run `Serein-0.2.0-Windows-x64-Setup.exe` for a current-user install. Windows may show a reputation warning. WebView2 is required.
- **Web Demo** — double-click `artifacts/Serein Demo.html` to try the sample notebook. Notes live in memory and reset on reload. The browser can persist settings and snippets locally. **Reset demo** clears these too.

These are local build outputs in `artifacts/`. A fresh checkout contains the source and screenshots. See [Windows packaging](docs/PACKAGING.md) for build instructions, checksums and verification scope.

## Work with a folder

Choose **Open folder** on desktop and select a Markdown folder in the Windows picker. The storage option controls where Serein keeps its index, workspace, version snapshots and Trash.

| Location | Behavior |
| --- | --- |
| Local AppData | Keeps Serein metadata outside the notebook in `%LOCALAPPDATA%\serein\caches\<folder-key>\`. Moving the folder changes the key. |
| In the folder | Creates `.serein/` in that folder. Include it in backups if you want to keep recovery data. |

**Keep the recovery files.** Deleting an entire cache directory can discard history and Trash. Changing the storage location can leave previous history in the original location. Notes and relative attachments stay in the folder. Serein ignores `.obsidian/` and rejects linked paths. Automatic saves check the disk revision for conflicts.

## Try the workspace

- Open notes in tabs, choose Editor, Split or Preview, and follow `[[Note|label]]` links. Use Backlinks to see where a note is mentioned.
- Search the folder, check off a task or use **Ctrl+Shift+D** for today's note. Set the daily folder and template under **Settings → Editor**.
- Explore the Graph, filter it or select a connected note. Use History to restore an earlier version as a copy.
- Press **Ctrl+,** to customize Appearance, panels, saved layouts and [CSS snippets](docs/CUSTOMIZATION.md). **Ctrl+Alt+Shift+S** disables custom CSS if it hides controls.

| Graph | Compact workspace |
| --- | --- |
| ![Graph of demo links](docs/screenshots/demo-graph.png) | ![Light workspace at minimum size](docs/screenshots/demo-light.png) |

## Development

To build the standalone Web Demo from source, run these commands from the repository root in PowerShell with Node.js 26 and npm installed.

```powershell
npm ci
npm run build
New-Item -ItemType Directory -Force -Path artifacts | Out-Null
node scripts/offline-demo.mjs
```

Run `npm test` for the frontend suite. Native development also needs Rust stable with the Windows MSVC toolchain, Visual Studio C++ Build Tools and WebView2. Run `npm run test:native` for Rust tests. The local 0.2.0 checks passed 82 frontend and 53 native tests, plus Clippy with warnings denied.

See [Windows build and verification steps](docs/PACKAGING.md) and [reference app notes](docs/REFERENCE-APPS.md).

## License

[MIT](LICENSE).
