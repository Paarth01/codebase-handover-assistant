import { join } from 'node:path';
import { Language, Parser, Query, type Tree } from 'web-tree-sitter';

let ready: Promise<void> | undefined;

/** Loads the web-tree-sitter runtime once per process. The caller passes the .wasm path (04 R9). */
export function initParser(runtimeWasm: string): Promise<void> {
  ready ??= Parser.init({ locateFile: () => runtimeWasm });
  return ready;
}

const PROBES = [
  {
    lang: 'java',
    file: 'tree-sitter-java.wasm',
    query: '(method_declaration name: (identifier) @name) @method',
    source: 'class A {\n  void findOwnerById() {}\n  int count() { return 0; }\n}\n',
  },
  {
    lang: 'python',
    file: 'tree-sitter-python.wasm',
    query: '(function_definition name: (identifier) @name) @function',
    source: 'def get_user_name(uid):\n    return uid\n\nclass B:\n    def save(self):\n        pass\n',
  },
] as const;

/**
 * W0 spike 2 (TQ-12, TC-138): the runtime and both vendored grammars load, and a symbol query returns
 * names with zero-based rows. Kept as a permanent smoke test. Parser, tree and query live on the WASM
 * heap, so they are freed explicitly even when parsing fails.
 */
export async function treeSitterProbe(runtimeWasm: string, grammarDir: string) {
  await initParser(runtimeWasm);
  const results = [];
  for (const p of PROBES) {
    const language = await Language.load(join(grammarDir, p.file));
    const parser = new Parser();
    const query = new Query(language, p.query);
    let tree: Tree | null = null;
    try {
      parser.setLanguage(language);
      tree = parser.parse(p.source);
      if (!tree) throw new Error(`tree-sitter returned no tree for ${p.lang}`);
      const names = query
        .captures(tree.rootNode)
        .filter((c) => c.name === 'name')
        .map((c) => ({ name: c.node.text, row: c.node.startPosition.row }));
      results.push({ lang: p.lang, abi: language.abiVersion, names });
    } finally {
      tree?.delete();
      query.delete();
      parser.delete();
    }
  }
  return results;
}
