const vscode = require('vscode');
const path = require('path');
const {execFile} = require('child_process');

//a copy of CLAUDE_NEXT_PATH in ../routes.js: the extension is packaged on its own
const NEXT_PATH = '/__code_portal/claude/next';
const POLL_INTERVAL_MS = 750;
const DEFAULT_METRO_URL = 'http://127.0.0.1:8081';

let isPolling = false;
let hasWarnedAboutClaude = false;

function getSetting(name, fallback) {
  return vscode.workspace.getConfiguration('codePortal').get(name, fallback);
}

function getWorkspaceRoots() {
  return (vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri.fsPath);
}

/**
 * Metro hands selections only to the window whose folder is its project, so the roots go along with each poll
 */
async function fetchNext(roots) {
  try {
    const metroUrl = getSetting('metroUrl', DEFAULT_METRO_URL).replace(/\/$/, '');
    const query = new URLSearchParams(roots.map(root => ['root', root]));
    const response = await fetch(`${metroUrl}${NEXT_PATH}?${query}`, {cache: 'no-store'});
    return response.ok ? await response.json() : null;
  } catch {
    //Metro is not running or not reachable; the next poll tries again
    return null;
  }
}

async function receiveSelection() {
  const roots = getWorkspaceRoots();
  //a window with no folder open can never be the project's window
  if (isPolling || roots.length === 0) {
    return;
  }
  isPolling = true;
  try {
    const message = await fetchNext(roots);
    if (message?.selection) {
      await sendToClaude(message.selection);
    }
    if (message?.focus || message?.selection) {
      await focusVSCodeWindow(roots[0]);
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`Code Portal could not hand the selection to Claude Code: ${reason}`);
  } finally {
    isPolling = false;
  }
}

async function focusVSCodeWindow(root) {
  if (process.platform === 'darwin') {
    //appRoot is <app bundle>/Contents/Resources/app. opening the folder this window already shows raises this
    //window, where activating the app by its bundle id would raise whichever window was used last
    const appBundle = path.resolve(vscode.env.appRoot, '..', '..', '..');
    await new Promise(resolve => execFile('/usr/bin/open', ['-a', appBundle, root], () => resolve()));
    return;
  }
  await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
}

async function findClaudeCommand(mode) {
  const claudeExtension = vscode.extensions.getExtension('anthropic.claude-code');
  if (claudeExtension) {
    await claudeExtension.activate();
  }
  const command = mode === 'chat' ? 'claude-vscode.addToChat' : 'claude-vscode.focus';
  const commands = await vscode.commands.getCommands(true);
  if (commands.includes(command)) {
    return command;
  }
  if (!hasWarnedAboutClaude) {
    hasWarnedAboutClaude = true;
    vscode.window.showWarningMessage('Code Portal could not find the Claude Code VS Code extension.');
  }
  return null;
}

async function sendToClaude(selection) {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
  const fileUri = vscode.Uri.file(path.isAbsolute(selection.file) ? selection.file : path.resolve(root, selection.file));
  const mode = getSetting('handoffMode', 'selection');
  const command = await findClaudeCommand(mode);
  if (!command) {
    return;
  }

  if (mode === 'chat') {
    await vscode.commands.executeCommand(command, fileUri);
    return;
  }

  const document = await vscode.workspace.openTextDocument(fileUri);
  const editor = await vscode.window.showTextDocument(document, {preview: true, preserveFocus: false});
  const lineIndex = Math.max(0, Math.min(document.lineCount - 1, selection.line - 1));
  const lineRange = document.lineAt(lineIndex).range;

  if (mode === 'both') {
    //Claude focuses its chat and inserts the selected file-and-line mention; its selection listener also
    //includes the selected text as context
    editor.selection = new vscode.Selection(lineRange.start, lineRange.end);
    await vscode.commands.executeCommand(command);
  } else {
    //Claude opens with no active selection, so no mention is inserted; selecting the line afterwards lets its
    //editor-selection listener add the source context without a file path in the chat input
    editor.selection = new vscode.Selection(lineRange.start, lineRange.start);
    await vscode.commands.executeCommand(command);
    editor.selection = new vscode.Selection(lineRange.start, lineRange.end);
  }
  editor.revealRange(lineRange, vscode.TextEditorRevealType.InCenter);
}

function activate(context) {
  const pollTimer = setInterval(receiveSelection, POLL_INTERVAL_MS);
  context.subscriptions.push({dispose: () => clearInterval(pollTimer)});
  receiveSelection();
}

module.exports = {activate};
