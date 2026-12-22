// esbuild.mjs (04 section 8.2)
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const production = process.argv.includes('--production');
const common = {
  bundle: true, minify: production, sourcemap: !production, logLevel: 'info',
  // W0 spike 2 finding: an `import` statement makes esbuild pick web-tree-sitter's ESM build, whose
  // createRequire(import.meta.url) breaks inside a CJS bundle. Force the CommonJS build instead.
  alias: { 'web-tree-sitter': './node_modules/web-tree-sitter/web-tree-sitter.cjs' },
};
const [extension] = await Promise.all([
  esbuild.build({ ...common, entryPoints: ['src/extension/extension.ts'], outfile: 'dist/extension.js',
                  format: 'cjs', platform: 'node', external: ['vscode', 'node:sqlite'], metafile: true }),
  esbuild.build({ ...common, entryPoints: ['src/cli/cha.ts'], outfile: 'dist/cli.js',
                  format: 'cjs', platform: 'node', external: ['node:sqlite'] }),
  esbuild.build({ ...common, entryPoints: ['src/webview/ask.ts'], outfile: 'media/ask.js',
                  format: 'iife', platform: 'browser' }),
]);
mkdirSync('dist', { recursive: true });
copyFileSync('node_modules/web-tree-sitter/web-tree-sitter.wasm', 'dist/web-tree-sitter.wasm');

// Third-party code is bundled into dist/extension.js, so its licence texts ship next to it in the VSIX.
const packages = new Set(Object.keys(extension.metafile.inputs)
  .map((file) => /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file)?.[1])
  .filter(Boolean));
const notices = [...packages].sort().map((root) => {
  const licence = readdirSync(root).find((f) => /^licen[cs]e/i.test(f));
  if (!licence) throw new Error(`No licence file in bundled package ${root}; add its notice by hand.`);
  return `==== ${root.slice(root.lastIndexOf('node_modules/') + 'node_modules/'.length)}\n\n${readFileSync(join(root, licence), 'utf8').trim()}\n`;
});
writeFileSync('dist/THIRD_PARTY_NOTICES.txt', notices.join('\n'));
