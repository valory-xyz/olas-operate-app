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

"""Fail unless `pyproject.toml` and `uv.lock` take olas-operate-middleware from a released (registry) version."""

import sys
import tomllib
from pathlib import Path
from typing import Any, Dict, List

PACKAGE = "olas-operate-middleware"
REPO_ROOT = Path(__file__).resolve().parent.parent


def non_release_sources(pyproject: Dict[str, Any], lock: Dict[str, Any]) -> List[str]:
    """Where the middleware does not come from a release: one line per source found."""
    found = []
    source = pyproject.get("tool", {}).get("uv", {}).get("sources", {}).get(PACKAGE)
    if source is not None:
        found.append(f"pyproject.toml [tool.uv.sources] {PACKAGE}: {source}")
    locked = [p for p in lock.get("package", []) if p.get("name") == PACKAGE]
    if not locked:
        found.append(f"uv.lock has no {PACKAGE} package")
    for package in locked:
        if "registry" not in package.get("source", {}):
            found.append(f"uv.lock {PACKAGE}: {package.get('source')}")
    return found


def main(repo_root: Path = REPO_ROOT) -> None:
    """Exit 1, naming each source, unless the middleware is a released version."""
    found = non_release_sources(
        tomllib.loads((repo_root / "pyproject.toml").read_text(encoding="utf-8")),
        tomllib.loads((repo_root / "uv.lock").read_text(encoding="utf-8")),
    )
    if found:
        print(
            f"A production release needs a released {PACKAGE}:",
            *found,
            sep="\n",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"{PACKAGE} is pinned to a release.")


if __name__ == "__main__":
    main()
