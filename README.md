# Repo2MD — Live Project Context

One Markdown file, always in sync with your whole project: **folder tree + every
file's relative path + contents**. Built for one job — pasting full project
context into Copilot Chat / any LLM without hand-maintaining it.

## What it does

- On every **save** (and on file **create/delete**), it regenerates
  `PROJECT_CONTEXT.md` at the workspace root (debounced, so bursts = one write).
- The file contains: a tree view of the project, then one section per file
  (`### relative/path`) with syntax-highlighted contents.
- Safe by default: skips `node_modules/.git/dist/...`, lock files, binaries,
  anything starting with `.env` (secrets never ride along), files over 64 KB,
  and its own output (no loops).
- Status bar shows the last sync time; click it to force a regeneration.

## Try it (2 minutes)

1. Open this folder (`repo2md/`) in VS Code.
2. Press **F5** ("Run Extension") — a second VS Code window opens.
3. In that window: **File → Open Folder** → pick `sample-playground/`.
4. `PROJECT_CONTEXT.md` appears at the root. Edit any file, **save**, watch it
   update (~1s). Create/delete a file — tree updates too.

CLI smoke test without VS Code: `node test/run.js [folder]`.

## Install for daily use (pick one)

**A. Package a VSIX (proper way):**
```bash
cd repo2md
npx @vscode/vsce package
```
Then VS Code → Extensions panel → `···` menu → **Install from VSIX** → pick
`repo2md-0.1.0.vsix`. Send the `.vsix` file to anyone — same install.

**B. Zero-tools way:** copy this folder to
`~/.vscode/extensions/amirmuz.repo2md-0.1.0` and restart VS Code.

## Settings (`Cmd/Ctrl+,` → search "repo2md")

| Setting | Default | Meaning |
|---|---|---|
| `repo2md.outputFile` | `PROJECT_CONTEXT.md` | Name of the generated file |
| `repo2md.autoUpdate` | `true` | Regenerate on save/create/delete |
| `repo2md.maxFileSizeKB` | `64` | Bigger files: listed in tree, contents skipped |
| `repo2md.profile` | `generic` | Stack preset — `playwright` also excludes playwright-report, test-results, blob-report, user-data (browser profiles), `.auth/` and storage-state secret files |
| `repo2md.extraIgnores` | `[]` | Extra file/folder names to exclude |
| `repo2md.includeContents` | `true` | `false` = tree only |

## Command

`Cmd/Ctrl+Shift+P` → **Repo2MD: Generate Project Context Now** (manual run,
also works with `autoUpdate` off).

## Notes

- Multi-root workspaces: one `PROJECT_CONTEXT.md` per root folder.
- `.gitignore`-aware filtering is a possible v0.2; for now use `extraIgnores`.
- Tip: add `PROJECT_CONTEXT.md` to the project's `.gitignore` — it's generated,
  not source.
