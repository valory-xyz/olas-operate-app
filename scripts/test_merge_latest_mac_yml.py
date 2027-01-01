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

"""Tests for merge-latest-mac-yml.sh."""

import subprocess
import tempfile
import unittest
from itertools import product
from pathlib import Path


SCRIPT = Path(__file__).parent / "merge-latest-mac-yml.sh"


def latest_mac_yml(arch: str, ending: str) -> str:
    """Get a latest-mac.yml as electron-builder writes it, with the given ending."""
    return f"""version: 1.2.3
files:
  - url: Pearl-1.2.3-{arch}-mac.zip
    sha512: {arch}-zip
    size: 1
path: Pearl-1.2.3-{arch}-mac.zip
sha512: {arch}-zip
releaseNotes: |
  Notes
releaseDate: '2027-01-01T00:00:00.000Z'{ending}"""


class TestMergeLatestMacYml(unittest.TestCase):
    """Test merge-latest-mac-yml.sh."""

    def test_update_needs_macos_13(self) -> None:
        """Test the minimum system version is there once, whichever files exist."""
        archs_cases = (("arm64", "x64"), ("arm64",), ("x64",))
        endings = ("\n", "", "\nminimumSystemVersion: 1.0.0\n")
        for archs, ending in product(archs_cases, endings):
            with self.subTest(archs=archs, ending=ending):
                lines = self.merge(archs, ending)
                self.assertEqual(
                    [line for line in lines if "minimumSystemVersion" in line],
                    ["minimumSystemVersion: 22.0.0"],
                )
                self.assertIn("version: 1.2.3", lines)
                self.assertNotIn("releaseNotes: |", lines)
                self.assertNotIn("  Notes", lines)
                self.assertIn("releaseDate: '2027-01-01T00:00:00.000Z'", lines)
                for arch in archs:
                    self.assertIn(f"  - url: Pearl-1.2.3-{arch}-mac.zip", lines)

    def merge(self, archs: tuple, ending: str) -> list:
        """Run the script on the files of the given architectures."""
        with tempfile.TemporaryDirectory() as folder:
            for arch in archs:
                (Path(folder) / arch).write_text(
                    latest_mac_yml(arch, ending), encoding="utf-8"
                )
            subprocess.run(  # nosec
                ["bash", str(SCRIPT), "arm64", "x64", "latest-mac.yml"],
                cwd=folder,
                check=True,
                capture_output=True,
            )
            merged = (Path(folder) / "latest-mac.yml").read_text(encoding="utf-8")
        return merged.splitlines()


if __name__ == "__main__":
    unittest.main()
