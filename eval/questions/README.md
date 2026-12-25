# Question sets (05 section 3)

One file per set and version, `<set>_v<N>.jsonl`: UTF-8, one JSON object per line. Every line must pass
[`question.schema.json`](question.schema.json) (05 section 3.5, with Week 2 D22) and the rules in
`test/unit/questions.test.mts` that a schema cannot state. Check a file with:

```bash
npx vitest run test/unit/questions.test.mts
```

| File | Status |
|---|---|
| `fixture_v1.jsonl` | Committed. 12 questions on the content fixture (`repo_url` `fixture:content`, `sha` = the fixture HEAD in `test/fixtures/heads.mts`) for the `cha eval` tests and the CI bundle smoke. Change it only together with the fixture builder: its file name is the metrics `set`, so a change moves the metrics hash. |
| `dev_v1.jsonl` | **Not written yet. It is the student's work (CHA-09, CHA-32):** 30 questions on the pinned Spring PetClinic commit. Nobody else writes these questions (05 sections 3.2 and 3.4, academic integrity). |

A frozen file never changes: a fix makes `<set>_v<N+1>.jsonl` and a line in `CHANGELOG.md` saying what changed, why, and
which results it invalidates (05 section 3.6).

## Writing `dev_v1.jsonl`

1. **Pin PetClinic (CHA-09).** `git clone -c core.autocrlf=false https://github.com/spring-projects/spring-petclinic <pc>`,
   pick a commit and record its full 40-character SHA (`git -C <pc> rev-parse HEAD`) in the developer guide's CLI
   quickstart ([docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)). Every line of the file uses that one `repo_url` and `sha`.
2. **Write from the code, before any CHA output** (05 sections 3.2 and 3.7): in VS Code with CHA disabled, one information
   need per question, at most 2 sentences and 2,000 characters, code or configuration only (not README-only), no question
   answerable from a file name alone, neutral wording, no personal data. At most 7 of the 14 locate and trace questions may
   contain an exact identifier from the code.
3. **Type mix (05 section 3.8).** At 30 lines the test requires exactly:

   | locate | trace | explain | impact | ownership | unanswerable |
   |---|---|---|---|---|---|
   | 8 | 6 | 7 | 4 | 0 | 5 |

   Every line has `answer_path` `ask`. A draft (fewer than 30 lines, such as CHA-09's first 15) passes once it holds at
   least 3 unanswerable questions; more than 30 lines fail.
4. **Gold answers and spans (05 section 3.3).** `gold_answer` 1-4 sentences; `gold_facts` 1-5 atomic facts; `key_facts`
   the indexes (from 0) of the facts needed for a full score. `evidence` spans `{path, start_line, end_line}` at the SHA,
   each as tight as possible and **at most 40 lines** (the validator allows 60 for model citations; gold is tighter).
   Check each span by hand: `git -C <pc> show <sha>:<path> | sed -n '<start>,<end>p'`. `cha eval` checks them again
   before any model call (an unindexed file or a line past the end is `bad_question_file`).
5. **Unanswerable questions** are plausible for PetClinic but not in its code at the SHA: `answerable` `false`,
   `gold_answer` `Not in the code at <sha>.`, `evidence` `[]`, and at least 5 `search_terms`: the synonyms you searched
   for, so a verifier can repeat the search.
6. **Verification.** No dev-set verifier is booked (the verifier starts in W3), so use `"verification": "self_checked"`
   with your own role code in `author` and `verified_by` (for example `Q1`). Role codes only, never names. The schema
   allows `self_checked` for the `dev` and `fixture` sets only.
7. Ids are unique across all files (`dev-001` to `dev-030`); question texts are unique in the file, because results join
   `qa_log` rows to questions by their text (D20).

Template lines (placeholders, not real questions; one line each in the file):

```json
{"schema_version":1,"id":"dev-001","set":"dev","repo_url":"https://github.com/spring-projects/spring-petclinic","sha":"<40-hex>","type":"locate","question":"Where is <entity> validated before it is saved?","answerable":true,"answer_path":"ask","gold_answer":"<1-4 sentences>","gold_facts":["<fact 1>","<fact 2>"],"key_facts":[0],"evidence":[{"path":"<path/To.java>","start_line":10,"end_line":24}],"alt_evidence":[],"source":"hand","from_commit":null,"author":"Q1","verified_by":"Q1","verification":"self_checked","notes":""}
{"schema_version":1,"id":"dev-026","set":"dev","repo_url":"https://github.com/spring-projects/spring-petclinic","sha":"<40-hex>","type":"unanswerable","question":"Where is <feature the code does not have> configured?","answerable":false,"answer_path":"ask","gold_answer":"Not in the code at <40-hex>.","evidence":[],"search_terms":["<term 1>","<term 2>","<term 3>","<term 4>","<term 5>"],"source":"hand","from_commit":null,"author":"Q1","verified_by":"Q1","verification":"self_checked","notes":""}
```

## Record, replay and `--from-log` (CHA-32; needs the key, after CHA-07 confirms the model IDs and prefixes)

`cha` is `node dist/cli.js` after `npm run build`. Set the key in the shell session only, never in a file. Use the same
model settings for recording and every replay: they are part of the cassette keys.

```bash
export GEMINI_API_KEY=<your key>   # shell only
export CHA_SALT=<private value> CHA_GENERATION_MODEL=<model id> CHA_EMBEDDING_MODEL=<model id> CHA_EMBEDDING_DIMENSION=768

# 1. Record into a FRESH database file (FTS5 statistics cover every snapshot in a file, so a second snapshot would
#    change rankings, prompts and cassette keys). Cassettes go to eval/cassettes/ (CHA_CASSETTE_DIR's default).
CHA_LLM_MODE=record node dist/cli.js index --repo <pc> --sha <sha> --visibility public --db pc-rec.sqlite
mkdir -p eval/results   # not in a fresh checkout, and cha eval refuses an --out whose folder is missing
CHA_LLM_MODE=record node dist/cli.js eval --db pc-rec.sqlite --questions eval/questions/dev_v1.jsonl --out eval/results/dev_v1-record.json

# 2. Replay with no key on another fresh file: the metrics hash must equal the record run's.
unset GEMINI_API_KEY
CHA_LLM_MODE=replay node dist/cli.js index --repo <pc> --sha <sha> --visibility public --db pc-replay.sqlite
CHA_LLM_MODE=replay node dist/cli.js eval --db pc-replay.sqlite --questions eval/questions/dev_v1.jsonl --out eval/results/dev_v1-replay.json
node -e "const [a,b]=process.argv.slice(1).map(f=>require(require('path').resolve(f)).run.metrics_sha256); console.log(a===b?'same metrics':'DIFFERENT', a, b)" eval/results/dev_v1-record.json eval/results/dev_v1-replay.json

# 3. The baseline CI compares against is the metrics object, verbatim (commit it with a one-line reason when it changes).
mkdir -p eval/baseline
node -e "process.stdout.write(JSON.stringify(require(require('path').resolve(process.argv[1])).metrics,null,2)+'\n')" eval/results/dev_v1-record.json > eval/baseline/dev_v1.json

# 4. NFR-10 (M2 acceptance 06 8.1 steps 8-9): delete a results file and rebuild it from qa_log alone, with no model call.
#    <eval_run> is the "eval_run" value printed by the record run (also in the results file's "run" object).
rm eval/results/dev_v1-record.json
node dist/cli.js eval --db pc-rec.sqlite --questions eval/questions/dev_v1.jsonl --from-log <eval_run> --out eval/results/dev_v1-record.json
```

Exit codes: 0 when the run is complete; 1 when a row errored or is missing (for example a replay cassette miss), a
`--baseline` differs, the snapshot was indexed by Week 1 code (`reindex_needed`) or the run id already has rows
(`eval_run_exists`); 2 for invalid input, an unindexed gold span, a file whose `sha` is not the snapshot's commit
(`sha_mismatch`) or a policy refusal. Without `--out` the file goes to
`eval/results/<eval_run>.json`; an existing file is never overwritten.

Before committing:

- Run `npx vitest run test/unit/llm.test.mts`: TC-87 stops being skipped once cassettes exist and fails on an
  `x-goog-api-key` header, the test key, a Google API key (`AIza...`) or any secretlint finding in them.
- Check the size: over 20 MB of cassettes means CI replays the fixture set only and the PetClinic replay moves to
  `eval-live.yml` (06 section 5.1).
- Commit `eval/questions/dev_v1.jsonl`, `eval/cassettes/`, `eval/cassettes/NOTICE` (PetClinic URL, SHA and Apache-2.0:
  the cassettes hold redacted PetClinic excerpts), `eval/baseline/dev_v1.json` and the record run's results file. The
  `eval` job in `ci.yml` then clones PetClinic at the SHA, replays the set twice and compares both with the baseline; it
  takes the model settings from the baseline's `config`, so nothing else needs editing.
