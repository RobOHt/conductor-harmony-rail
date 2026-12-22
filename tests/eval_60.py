"""Run the 60-case evaluation suite against python/harmony_engine.py and print JSON summary."""

from __future__ import annotations

import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PYTHON_DIR = os.path.join(ROOT, "python")
if PYTHON_DIR not in sys.path:
    sys.path.insert(0, PYTHON_DIR)

from harmony_engine import run_eval_suite_60


def main() -> None:
    summary = run_eval_suite_60()
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    if summary["total"] != 60 or summary["failed"] != 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
