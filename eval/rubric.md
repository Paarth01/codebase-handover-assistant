# Grading rubric (DRAFT, not frozen)

> **DRAFT.** Written in W3 from 05 section 5.10 for CHA-43 (E13). It is not in force until the `eval-v1-frozen` tag (05
> section 6.1). Items marked *(proposed)* are build-time defaults (04's Week 3 notes; 07 DL-32, open question Q6)
> for the student to confirm or change before the freeze; after the tag, any change is a logged *post hoc* decision.
> Worked examples (item 10) are still to be added, from development-set answers only.

## 1. Scores (05 section 5.10, verbatim)

| Score | Answerable (locate, trace, explain, impact) | Ownership | Unanswerable |
|---|---|---|---|
| 2 | All key facts correct, **and** the evidence overlaps a gold or alternative span (same file and intersecting lines, or the same method) | The first person named is a gold DOA author | States that it is not in the code |
| 1 | Some key facts correct; or correct facts with missing or wrong evidence | The first person named has commits to the file but is not a DOA author | Hedges ("probably not there") without asserting a location |
| 0 | Wrong, empty, skipped or timed out with nothing usable, or "not in the code" | Anyone else, or no answer | Asserts a location or a behaviour |

Key facts are the gold facts marked `[key]` in the sheet's `gold_facts` column.

## 2. Evidence

- Every answer shows its evidence in one format, whatever the condition: `path:start-end`, one per citation, in square
  brackets after the claim (05 section 5.10 step 1). Gold evidence uses the same format; alternative spans start with `alt`.
- Check overlap by opening the file at the question set's SHA (`git show <sha>:<path>`) in VS Code **with CHA disabled**.
  "The same method" counts as overlap.

## 3. Markers with no claim *(proposed)*

| Marker in the `answer` column | Meaning | Answerable | Unanswerable |
|---|---|---|---|
| `[states: not in the code]` | The system refused: any `cha` refusal; a `no_retrieval` refusal by the model itself (05 section 4.2 metric 4) | 0 | 2 |
| `[no usable answer]` | `no_retrieval` output that broke the answer schema twice | 0 | 0 |

## 4. `no_retrieval` answers *(proposed)*

Graded on the model's raw claims: every claim of its final response that passes the answer schema, with its citations
as given. A citation to a missing file or to the wrong lines is "missing or wrong evidence" (at most 1). A citation to a
real file outside the evaluation module counts the same way (03 FR-21: only indexed files can be cited).

## 5. `cha` answers

Only the verified claims are shown and graded. Unsupported claims, leads and excerpts are not part of the answer and are
not in the sheet.

## 6. `support` column *(proposed)*

`yes` when the cited lines alone establish every claim in the answer; a partial match counts as `no`; blank when the
answer has no citation (a marker row). The import reads `yes`, `no` or blank, in any case.

## 7. `facts_present` column *(proposed, optional)*

The number of gold facts present in the answer, from 0 to the number of gold facts. A marker row gets 0 when the question
is answerable. Fact recall (05 metric 7) is computed only when every answerable row of a condition has a value.

## 8. Ownership questions

Ownership (`risk`-path) questions are not in the automated sheet. They are scored by hand against `cha risk --json`
under RQ4, after the peer sets are written (04 section 3.15).

## 9. Procedure (05 section 5.10)

1. Export blind: `cha eval --db <db> --questions <set> --export-sheet <sheet.csv> --key <key.csv> --from-log <run>
   [--from-log <run>]...`. Only complete runs export. Keep the key away from graders until grading and the agreement
   check are done.
2. The student grades every row (`accuracy` 0, 1 or 2; `support`; optionally `facts_present`; `notes` is ignored).
3. A second grader, not a participant, independently grades a stratified random sample of at least 20% of rows,
   stratified by condition and question type, with a fixed seed. Their sheet sits beside the first as `<stem>.g2.csv`
   *(proposed)*.
4. Unweighted Cohen's kappa on the 0/1/2 scores and the exact-agreement rate are computed before any discussion
   (analysis script, CHA-45b/CHA-48b).
5. If kappa is below 0.6 (proposed in 05), clarify this rubric with worked examples and both graders regrade every row.
6. Final scores are set after discussion. Import them: `cha eval --questions <set> --import-grades <sheet.csv>
   --key <key.csv> [--out <file.json>]`.
7. Commit the graded sheet and its key under `eval/grades/` *(proposed)* once grading and kappa are done, so every
   number can be recomputed (05 section 4.7). The sheets hold no participant data.

## 10. Worked examples

To be added before the freeze, from **development-set** answers only, never from evaluation answers (05 section 3.7
rules 1 and 3).
