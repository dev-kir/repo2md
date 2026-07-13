'use strict';
// Repo2MD core generator — walks a folder, builds a tree + per-file contents Markdown.
// Used by BOTH the VS Code extension (extension.js) and the CLI test harness (test/run.js).

const fs = require('fs');
const path = require('path');

const DEFAULT_DIR_IGNORES = new Set([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'out', 'build', '.next',
  '__pycache__', '.venv', 'venv', '.idea', 'coverage', '.pytest_cache',
  'target', 'obj', '.gradle', '.terraform'
]);

// Files never embedded: locks (huge, useless to an LLM) + secrets (SAFETY: never
// let credentials ride along into a Copilot paste).
const DEFAULT_FILE_IGNORES = new Set([
  '.DS_Store', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'poetry.lock',
  'Thumbs.db', 'id_rsa', 'id_ed25519'
]);

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.bmp', '.webp', '.pdf', '.zip', '.gz',
  '.tgz', '.tar', '.7z', '.rar', '.jar', '.class', '.exe', '.dll', '.so', '.dylib',
  '.bin', '.dat', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp3', '.wav', '.mp4',
  '.mov', '.avi', '.sqlite', '.db', '.pyc', '.vsix', '.docx', '.xlsx', '.pptx'
]);

const LANG_BY_EXT = {
  '.js': 'javascript', '.jsx': 'jsx', '.ts': 'typescript', '.tsx': 'tsx',
  '.mjs': 'javascript', '.cjs': 'javascript', '.py': 'python', '.java': 'java',
  '.groovy': 'groovy', '.gs': 'javascript', '.go': 'go', '.rs': 'rust',
  '.rb': 'ruby', '.php': 'php', '.sh': 'bash', '.bash': 'bash', '.zsh': 'bash',
  '.ps1': 'powershell', '.bat': 'bat', '.sql': 'sql', '.html': 'html',
  '.htm': 'html', '.css': 'css', '.scss': 'scss', '.less': 'less',
  '.json': 'json', '.yaml': 'yaml', '.yml': 'yaml', '.xml': 'xml',
  '.md': 'markdown', '.toml': 'toml', '.ini': 'ini', '.cfg': 'ini',
  '.conf': 'ini', '.tf': 'hcl', '.cs': 'csharp', '.c': 'c', '.h': 'c',
  '.cpp': 'cpp', '.hpp': 'cpp', '.kt': 'kotlin', '.swift': 'swift',
  '.vue': 'vue', '.svelte': 'svelte'
};

const LANG_BY_BASENAME = {
  'dockerfile': 'dockerfile', 'makefile': 'makefile',
  'jenkinsfile': 'groovy', 'vagrantfile': 'ruby'
};

// Preset ignore profiles for specific stacks. A profile ADDS to the defaults.
const PROFILES = {
  generic: { dirs: [], files: [] },
  playwright: {
    // generated artifacts + persistent browser profiles = pure noise for an LLM
    dirs: [
      'playwright-report', 'test-results', 'blob-report', 'user-data',
      '.auth', '.cache', 'traces', 'screenshots', 'videos'
    ],
    // storage-state files carry live session cookies = secrets
    files: ['storageState.json', 'auth.json', 'user.json', 'state.json']
  }
};

function langFor(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (LANG_BY_BASENAME[base]) return LANG_BY_BASENAME[base];
  return LANG_BY_EXT[path.extname(base).toLowerCase()] || '';
}

function looksBinary(filePath) {
  if (BINARY_EXTS.has(path.extname(filePath).toLowerCase())) return true;
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(8000);
    const n = fs.readSync(fd, buf, 0, 8000, 0);
    fs.closeSync(fd);
    for (let i = 0; i < n; i++) if (buf[i] === 0) return true; // null byte = binary
    return false;
  } catch {
    return true;
  }
}

function collectOptions(userOpts = {}) {
  const profile = PROFILES[userOpts.profile] ? userOpts.profile : 'generic';
  return {
    outputFile: userOpts.outputFile || 'PROJECT_CONTEXT.md',
    maxFileSizeKB: userOpts.maxFileSizeKB != null ? userOpts.maxFileSizeKB : 64,
    extraIgnores: new Set(userOpts.extraIgnores || []),
    includeContents: userOpts.includeContents !== false,
    profile,
    profileDirs: new Set(PROFILES[profile].dirs),
    profileFiles: new Set(PROFILES[profile].files)
  };
}

function shouldIgnore(name, opts) {
  if (name === opts.outputFile) return true;          // never embed our own output (loop guard)
  if (name.startsWith('.env')) return true;            // SAFETY: .env, .env.local, ... = secrets
  return DEFAULT_DIR_IGNORES.has(name) ||
         DEFAULT_FILE_IGNORES.has(name) ||
         opts.profileDirs.has(name) ||
         opts.profileFiles.has(name) ||
         opts.extraIgnores.has(name);
}

function walk(dir, opts, treeLines, files, prefix) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries = entries
    .filter(e => !shouldIgnore(e.name, opts))
    .sort((a, b) => (a.isDirectory() === b.isDirectory())
      ? a.name.localeCompare(b.name)
      : (a.isDirectory() ? -1 : 1)); // folders first, then files, both alphabetical
  entries.forEach((e, i) => {
    const isLast = i === entries.length - 1;
    const branch = isLast ? '└── ' : '├── ';
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      treeLines.push(prefix + branch + e.name + '/');
      walk(full, opts, treeLines, files, prefix + (isLast ? '    ' : '│   '));
    } else if (e.isFile()) {
      treeLines.push(prefix + branch + e.name);
      files.push(full);
    }
  });
}

function generateMarkdown(rootDir, userOpts) {
  const opts = collectOptions(userOpts);
  const treeLines = [path.basename(rootDir) + '/'];
  const files = [];
  walk(rootDir, opts, treeLines, files, '');

  const parts = [];
  parts.push(`# Project Context — ${path.basename(rootDir)}`);
  parts.push('');
  parts.push(`> Auto-generated by **Repo2MD** — ${new Date().toISOString()}. Do not edit: this file is overwritten on every save.`);
  parts.push('');
  parts.push('## Folder structure');
  parts.push('');
  parts.push('```');
  parts.push(...treeLines);
  parts.push('```');
  parts.push('');

  if (opts.includeContents) {
    parts.push('## Files');
    parts.push('');
    for (const f of files) {
      const rel = path.relative(rootDir, f).split(path.sep).join('/');
      parts.push(`### \`${rel}\``);
      parts.push('');
      let sizeKB = 0;
      try { sizeKB = fs.statSync(f).size / 1024; } catch { /* keep 0 */ }
      if (looksBinary(f)) {
        parts.push(`_(binary file — ${sizeKB.toFixed(1)} KB — contents omitted)_`);
      } else if (sizeKB > opts.maxFileSizeKB) {
        parts.push(`_(contents skipped — ${sizeKB.toFixed(1)} KB exceeds the ${opts.maxFileSizeKB} KB limit; raise \`repo2md.maxFileSizeKB\` to include)_`);
      } else {
        let content = '';
        try { content = fs.readFileSync(f, 'utf8'); } catch { content = '(unreadable)'; }
        // If the file itself contains ``` fences, wrap with a longer fence so Markdown stays valid.
        const fence = content.includes('```') ? '````' : '```';
        parts.push(fence + langFor(f));
        parts.push(content.replace(/\n$/, ''));
        parts.push(fence);
      }
      parts.push('');
    }
  }
  return { markdown: parts.join('\n'), fileCount: files.length };
}

function writeContextFile(rootDir, userOpts) {
  const opts = collectOptions(userOpts);
  const { markdown, fileCount } = generateMarkdown(rootDir, userOpts);
  const outPath = path.join(rootDir, opts.outputFile);
  fs.writeFileSync(outPath, markdown, 'utf8');
  return { outPath, fileCount };
}

module.exports = { generateMarkdown, writeContextFile };
