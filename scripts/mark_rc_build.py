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

RC_TAG = re.compile(r"v[0-9]+\.[0-9]+\.[0-9]+-rc[0-9]+")
MARKER = "pearl_rc_build"


def pyinstaller_rc_args(tag: str, marker_dir: Path) -> str:
    """`--add-data` for the marker, created in `marker_dir`, when `tag` is an RC tag; else nothing."""
    if RC_TAG.fullmatch(tag) is None:
        return ""
    (marker_dir / MARKER).touch()
    return f"--add-data {MARKER}:."


def main(argv: list[str]) -> None:
    """Print the arguments for the tag in `argv[1]`, saying on stderr whether the bundle gets the marker."""
    tag = argv[1]
    args = pyinstaller_rc_args(tag, Path.cwd())
    outcome = "adds the RC marker" if args else "is not an RC tag: no RC marker"
    print(f"{tag} {outcome}", file=sys.stderr)
    print(args)


if __name__ == "__main__":
    main(sys.argv)
