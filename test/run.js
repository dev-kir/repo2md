'use strict';
// CLI harness: proves the generator works without needing VS Code.
// Usage: node test/run.js [targetFolder] [profile]

const path = require('path');
const { writeContextFile } = require('../lib/generator');

const target = process.argv[2] || path.join(__dirname, '..', 'sample-playground');
const profile = process.argv[3] || 'generic';
const res = writeContextFile(target, { profile });
console.log(`wrote ${res.outPath} (${res.fileCount} files embedded, profile=${profile})`);
