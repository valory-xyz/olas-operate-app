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

"""Print the PyInstaller arguments that add the RC marker to the middleware bundle: for an RC tag only, after creating the marker file."""

import re
import sys
from pathlib import Path

RC_TAG_PATTERN = re.compile(r"v[0-9]+\.[0-9]+\.[0-9]+-rc[0-9]+")
# The middleware's RC_BUILD_MARKER, which it looks for at the bundle root.
MARKER = "pearl_rc_build"


def mark_rc_build(tag: str, marker_dir: Path) -> str:
    """Create the marker in `marker_dir` for an RC tag and return its `--add-data` argument; else return nothing."""
    if RC_TAG_PATTERN.fullmatch(tag) is None:
        return ""
    (marker_dir / MARKER).touch()
    return f"--add-data {MARKER}:."


def main(argv: list[str]) -> None:
    """Print the PyInstaller arguments on stdout, and the outcome on stderr."""
    tag = argv[1]
    args = mark_rc_build(tag, Path.cwd())
    outcome = "adds the RC marker" if args else "is not an RC tag: no RC marker"
    print(f"{tag} {outcome}", file=sys.stderr)
    print(args)


if __name__ == "__main__":
    main(sys.argv)
