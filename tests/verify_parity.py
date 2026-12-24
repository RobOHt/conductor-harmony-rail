"""Cross-language TypeScript <-> Python 60-case SHA-256 parity verifier."""

from __future__ import annotations

import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _run_json(cmd: list[str], label: str) -> dict:
    proc = subprocess.run(
        cmd,
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if proc.returncode != 0:
        print(f"[FAIL] {label} exited with code {proc.returncode}", file=sys.stderr)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        if proc.stdout:
            print(proc.stdout, file=sys.stderr)
        sys.exit(1)
    return json.loads(proc.stdout)


def main() -> None:
    ts_res = _run_json(["node", os.path.join("tests", "run_ts_eval.mjs")], "TypeScript eval60")
    py_res = _run_json([sys.executable, os.path.join("tests", "eval_60.py")], "Python eval60")

    assert ts_res["total"] == 60, f"TS total={ts_res['total']}"
    assert py_res["total"] == 60, f"PY total={py_res['total']}"
    assert ts_res["passed"] == 60 and ts_res["failed"] == 0, f"TS passed={ts_res['passed']}/60"
    assert py_res["passed"] == 60 and py_res["failed"] == 0, f"PY passed={py_res['passed']}/60"

    mismatches = []
    matched = 0
    for ts_case, py_case in zip(ts_res["cases"], py_res["cases"]):
        if ts_case["id"] != py_case["id"] or ts_case["canonicalSha256"] != py_case["canonicalSha256"]:
            mismatches.append((ts_case["id"], ts_case["canonicalSha256"], py_case["canonicalSha256"]))
        else:
            matched += 1

    if mismatches:
        print(f"[FAIL] SHA-256 parity mismatches ({len(mismatches)}/60):", file=sys.stderr)
        for cid, h_ts, h_py in mismatches:
            print(f"  {cid}: TS={h_ts} != PY={h_py}", file=sys.stderr)
        sys.exit(1)

    if ts_res["suiteSha256"] != py_res["suiteSha256"]:
        print(
            f"[FAIL] suiteSha256 mismatch: TS={ts_res['suiteSha256']} != PY={py_res['suiteSha256']}",
            file=sys.stderr,
        )
        sys.exit(1)

    print(f"TS Eval: {ts_res['passed']}/{ts_res['total']} PASSED")
    print(f"PY Eval: {py_res['passed']}/{py_res['total']} PASSED")
    print(f"60/60 PASSED")
    print(f"{matched}/60 SHA-256 PARITY MATCH")
    print(f"suiteSha256: {ts_res['suiteSha256']}")

    # run_ts_eval.mjs checks the same questions on the TypeScript side.
    sys.path.insert(0, os.path.join(ROOT, "python"))
    import harmony_engine as engine

    state = engine.get_initial_portfolio_state()
    with open(os.path.join(ROOT, "tests", "question_matching.json"), encoding="utf-8") as fh:
        want = json.load(fh)
    answered = [q for q in want["recipeRefuses"] if engine.compile_and_run_recipe(state, "director", q)["ok"]]
    answered += [q for q in want["playbookAbstains"] if not engine.ask_playbook(state, q)["abstained"]]
    assert not answered, f"Questions nothing covers were answered anyway: {answered}"
    for question, clause_id in want["playbookAnswers"].items():
        cited = [c["clauseId"] for c in engine.ask_playbook(state, question)["citations"]]
        assert cited[:1] == [clause_id], f"{question!r} cited {cited}, expected {clause_id}"
    print(f"{sum(len(v) for v in want.values())} QUESTION MATCHING CHECKS PASSED")


if __name__ == "__main__":
    main()
