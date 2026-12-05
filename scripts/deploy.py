#!/usr/bin/env python3
"""Cross-platform quality gate & git push script (Windows PowerShell + Linux/macOS)."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def run_cmd(cmd: list[str], env: dict[str, str] | None = None) -> None:
    print(f"+ {' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=str(REPO_ROOT), env=env)
    if res.returncode != 0:
        print(f"[deploy] Gate failed with exit code {res.returncode}. Aborting push.", file=sys.stderr)
        sys.exit(res.returncode)


def main() -> None:
    test_env = os.environ.copy()
    test_env["USE_STUB_MODEL"] = "1"
    test_env["PYTHONPATH"] = str(REPO_ROOT)

    print("[deploy] 1/3 Running unit & contract test suite...")
    run_cmd([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"], env=test_env)

    print("[deploy] 2/3 Running offline evaluation gate...")
    run_cmd([sys.executable, "-m", "model.eval", "--offline"], env=test_env)

    repo_url = os.environ.get("GITHUB_REPO_URL", "").strip()
    print("[deploy] 3/3 Pushing verified commits to remote...")
    if repo_url:
        remotes = subprocess.check_output(["git", "remote"], cwd=str(REPO_ROOT), text=True).split()
        if "origin" in remotes:
            run_cmd(["git", "remote", "set-url", "origin", repo_url])
        else:
            run_cmd(["git", "remote", "add", "origin", repo_url])

    run_cmd(["git", "push", "-u", "origin", "HEAD"])
    print("[deploy] Push succeeded.")


if __name__ == "__main__":
    main()
