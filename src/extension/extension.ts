import * as vscode from 'vscode';
import { join } from 'node:path';

// Must-feature commands as W0 stubs (07 CHA-71). Should-feature commands are contributed when built (07 section 11.2).
const STUB_COMMANDS = ['cha.index', 'cha.provider.switch', 'cha.apiKey.set', 'cha.apiKey.clear', 'cha.purge'];

const emptyTree: vscode.TreeDataProvider<vscode.TreeItem> = {
  getChildren: () => [],
  getTreeItem: (item) => item,
};

function placeholderHtml(webview: vscode.Webview): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${webview.cspSource}; style-src ${webview.cspSource};">
</head>
<body><p>Ask arrives at milestone M3. Index a repository first.</p></body>
</html>`;
}

/** Registers only; opens no database and loads no grammar or secret scanner (NFR-16). */
export function activate(context: vscode.ExtensionContext) {
  for (const id of STUB_COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () =>
        vscode.window.showInformationMessage(`${id} is not built yet (Week 0 scaffold).`)),
    );
  }
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('cha.ask', {
      resolveWebviewView: (view) => { view.webview.html = placeholderHtml(view.webview); },
    }),
    vscode.window.registerTreeDataProvider('cha.risk', emptyTree),
    vscode.window.registerTreeDataProvider('cha.questions', emptyTree),
    // W0 spikes inside the extension host (TC-137 to TC-139). Registered, not contributed: not in the palette.
    // Core is imported lazily so activation never loads node:sqlite, web-tree-sitter or secretlint (NFR-16).
    vscode.commands.registerCommand('cha._spike', async () => {
      const { runSpikes } = await import('../core/spikes.js');
      return runSpikes({
        runtimeWasm: join(context.extensionPath, 'dist', 'web-tree-sitter.wasm'),
        grammarDir: join(context.extensionPath, 'grammars'),
        dbFile: join(context.globalStorageUri.fsPath, 'spike', 'probe.db'),
      });
    }),
  );
  // Test accessor: only in Test mode, so the shipped extension exposes nothing extra (04 section 3.13.1).
  return context.extensionMode === vscode.ExtensionMode.Test ? { globalStorageUri: context.globalStorageUri } : undefined;
}

export function deactivate(): void {}
