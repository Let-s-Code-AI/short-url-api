"""Uruchamia komplet kontroli jakości: lint, format, testy z pokryciem.

Użycie: uv run python check.py   (to samo wykonuje CI)
"""

import subprocess
import sys

STEPS: list[tuple[str, list[str]]] = [
    ("ruff check", ["ruff", "check", "."]),
    ("ruff format --check", ["ruff", "format", "--check", "."]),
    ("pytest + coverage", ["pytest"]),
]


def main() -> int:
    failed: list[str] = []
    for name, cmd in STEPS:
        print(f"\n=== {name} ===", flush=True)
        if subprocess.run(cmd).returncode != 0:
            failed.append(name)
    print()
    if failed:
        print("FAILED:", ", ".join(failed))
        return 1
    print("OK: wszystkie kontrole przeszły")
    return 0


if __name__ == "__main__":
    sys.exit(main())
