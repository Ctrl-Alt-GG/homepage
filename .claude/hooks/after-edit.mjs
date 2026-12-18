#!/usr/bin/env node
// Claude Code PostToolUse hook for Edit and Write: runs the source rules of
// scripts/check-source.mjs on the file just written and sends what it finds
// back to Claude (exit 2), so the fix happens while the file is still open.
import { checkSource, sourceFiles } from '../../scripts/check-source.mjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const { tool_input: toolInput = {}, tool_response: toolResponse = {} } = JSON.parse(input || '{}');
const path = toolInput.file_path ?? toolResponse.filePath;
if (!path) process.exit(0);

const findings = checkSource(sourceFiles([path]));
if (!findings.length) process.exit(0);
for (const { message, where } of findings) console.error(`${where.file}:${where.line}: ${message}`);
console.error('Fix these in the file you just wrote; the rules are in scripts/check-source.mjs.');
process.exit(2);
