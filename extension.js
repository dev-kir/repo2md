'use strict';
// Repo2MD — VS Code extension entry point.
// Keeps PROJECT_CONTEXT.md in sync with the workspace: tree + every file's contents.

const vscode = require('vscode');
const path = require('path');
const { writeContextFile } = require('./lib/generator');

let debounceTimer = null;
let statusItem = null;

function cfg() {
  const c = vscode.workspace.getConfiguration('repo2md');
  return {
    outputFile: c.get('outputFile', 'PROJECT_CONTEXT.md'),
    autoUpdate: c.get('autoUpdate', true),
    maxFileSizeKB: c.get('maxFileSizeKB', 64),
    extraIgnores: c.get('extraIgnores', []),
    includeContents: c.get('includeContents', true),
    profile: c.get('profile', 'generic')
  };
}

function regenerateAll(showToast) {
  const folders = vscode.workspace.workspaceFolders || [];
  const options = cfg();
  for (const folder of folders) {
    try {
      const { outPath, fileCount } = writeContextFile(folder.uri.fsPath, options);
      if (statusItem) {
        statusItem.text = `$(markdown) Repo2MD: ${fileCount} files · ${new Date().toLocaleTimeString()}`;
        statusItem.tooltip = `Last sync: ${outPath}`;
        statusItem.show();
      }
      if (showToast) {
        vscode.window.showInformationMessage(`Repo2MD: wrote ${path.basename(outPath)} (${fileCount} files)`);
      }
    } catch (err) {
      vscode.window.showErrorMessage(`Repo2MD failed: ${err.message}`);
    }
  }
}

// Debounce so a burst of saves/creates causes ONE regeneration, not many.
function schedule() {
  if (!cfg().autoUpdate) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => regenerateAll(false), 800);
}

function isOwnOutput(fsPath) {
  return path.basename(fsPath) === cfg().outputFile; // loop guard
}

function activate(context) {
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusItem.command = 'repo2md.generate';
  context.subscriptions.push(statusItem);

  // Manual command: Cmd/Ctrl+Shift+P -> "Repo2MD: Generate Project Context Now"
  context.subscriptions.push(
    vscode.commands.registerCommand('repo2md.generate', () => regenerateAll(true))
  );

  // Every SAVE regenerates (the friend's core ask).
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(doc => {
      if (!isOwnOutput(doc.uri.fsPath)) schedule();
    })
  );

  // File created/deleted/renamed -> tree changed -> regenerate.
  const watcher = vscode.workspace.createFileSystemWatcher('**/*');
  const onFsEvent = uri => { if (!isOwnOutput(uri.fsPath)) schedule(); };
  watcher.onDidCreate(onFsEvent);
  watcher.onDidDelete(onFsEvent);
  context.subscriptions.push(watcher);

  // Initial generation when the workspace opens.
  schedule();
}

function deactivate() {}

module.exports = { activate, deactivate };
