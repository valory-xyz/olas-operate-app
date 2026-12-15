#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# ------------------------------------------------------------------------------
#
#   Copyright 2026 Valory AG
#
#   Licensed under the Apache License, Version 2.0 (the "License");
#   you may not use this file except in compliance with the License.
#   You may obtain a copy of the License at
#
#       http://www.apache.org/licenses/LICENSE-2.0
#
#   Unless required by applicable law or agreed to in writing, software
#   distributed under the License is distributed on an "AS IS" BASIS,
#   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
#   See the License for the specific language governing permissions and
#   limitations under the License.
#
# ------------------------------------------------------------------------------

"""Fail when `pyproject.toml` or `uv.lock` takes olas-operate-middleware from git rather than a release."""

import sys
import tomllib
from pathlib import Path
from typing import Any, Dict, List

PACKAGE = "olas-operate-middleware"
REPO_ROOT = Path(__file__).resolve().parent.parent


def git_pins(pyproject: Dict[str, Any], lock: Dict[str, Any]) -> List[str]:
    """Where the middleware comes from git: one line per pin found."""
    pins = []
    source = pyproject.get("tool", {}).get("uv", {}).get("sources", {}).get(PACKAGE)
    if isinstance(source, dict) and "git" in source:
        pins.append(f"pyproject.toml [tool.uv.sources] {PACKAGE}: {source['git']}")
    for package in lock.get("package", []):
        if package.get("name") == PACKAGE and "git" in package.get("source", {}):
            pins.append(f"uv.lock {PACKAGE}: {package['source']['git']}")
    return pins


def main() -> None:
    """Exit 1, naming each pin, when the middleware is pinned to a git revision."""
    pins = git_pins(
        tomllib.loads((REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")),
        tomllib.loads((REPO_ROOT / "uv.lock").read_text(encoding="utf-8")),
    )
    if pins:
        print(
            "A production release needs a released olas-operate-middleware, not a git pin:",
            *pins,
            sep="\n",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"{PACKAGE} is pinned to a release.")


if __name__ == "__main__":
    main()
