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

"""Tests for scripts/mark_rc_build.py."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from mark_rc_build import MARKER, pyinstaller_rc_args  # noqa: E402


class PyinstallerRcArgsTest(unittest.TestCase):
    """Only an RC tag's bundle gets the marker."""

    def test_rc_tag_adds_the_marker(self) -> None:
        """An RC tag creates the marker and adds it at the bundle root."""
        for tag in ("v1.17.0-rc1", "v10.0.12-rc23"):
            with self.subTest(tag=tag), tempfile.TemporaryDirectory() as tmp:
                self.assertEqual(
                    pyinstaller_rc_args(tag, Path(tmp)), f"--add-data {MARKER}:."
                )
                self.assertTrue((Path(tmp) / MARKER).is_file())

    def test_other_tags_get_no_marker(self) -> None:
        """Production, signed and malformed tags create nothing and add nothing."""
        for tag in (
            "v1.17.0",
            "v1.17.0-signed",
            "v1.17.0-rc1-signed",
            "v1.17.0-rc",
            "v1.17.0-rc.1",
            "v1.17.0-RC1",
            "1.17.0-rc1",
            "v1.17-rc1",
            "xv1.17.0-rc1",
            "v1.17.0-rc1\n",
            "v１.17.0-rc1",
        ):
            with self.subTest(tag=tag), tempfile.TemporaryDirectory() as tmp:
                self.assertEqual(pyinstaller_rc_args(tag, Path(tmp)), "")
                self.assertEqual(list(Path(tmp).iterdir()), [])


if __name__ == "__main__":
    unittest.main()
