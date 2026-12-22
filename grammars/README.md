# Vendored tree-sitter grammars

Loaded by `web-tree-sitter` 0.27.3 at runtime; builds never fetch them (04 R9, 03 D-07). Copied out of the official npm tarballs with `npm pack` (no install scripts run) on 22 December 2026. Both are MIT-licensed; the licence files sit next to them.

| File | Source | SHA-256 |
|---|---|---|
| `tree-sitter-java.wasm` | npm `tree-sitter-java@0.23.5` | `4fdeac4ca6ca089f06c6f7e562abcac1733cd465728cc7031ebb73c2019122c4` |
| `tree-sitter-python.wasm` | npm `tree-sitter-python@0.25.0` | `16108b50df4ee9a30168794252ab55e7c93bfc5765d7fa0aa3e335752c515f47` |

Do not replace these with `tree-sitter-wasms`: its files fail to load in web-tree-sitter 0.27.3. To update a grammar, repeat `npm pack <grammar>@<version>`, copy the `.wasm`, update this table and re-run the spike tests (TC-138).
