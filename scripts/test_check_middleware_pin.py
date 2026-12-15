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

"""Tests for check_middleware_pin.py."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from check_middleware_pin import PACKAGE, non_release_sources  # noqa: E402

REGISTRY = {"registry": "https://pypi.org/simple"}
GIT = {"git": "https://github.com/valory-xyz/olas-operate-middleware.git?rev=abc#abc"}


def _lock(source: dict) -> dict:
    return {"package": [{"name": "other", "source": {}}, {"name": PACKAGE, "source": source}]}


class TestNonReleaseSources(unittest.TestCase):
    """non_release_sources."""

    def test_registry_release_passes(self) -> None:
        """A registry version with no uv source override passes."""
        self.assertEqual(non_release_sources({}, _lock(REGISTRY)), [])

    def test_git_pin_fails_in_both_files(self) -> None:
        """A git source is named for pyproject.toml and uv.lock."""
        pyproject = {"tool": {"uv": {"sources": {PACKAGE: {"git": GIT["git"], "rev": "abc"}}}}}
        found = non_release_sources(pyproject, _lock(GIT))
        self.assertEqual(len(found), 2)
        self.assertIn("pyproject.toml", found[0])
        self.assertIn("uv.lock", found[1])

    def test_url_path_and_editable_sources_fail(self) -> None:
        """Any lock source other than a registry fails."""
        for source in ({"url": "https://x/whl"}, {"path": "../mw"}, {"editable": "../mw"}, {"directory": "../mw"}):
            with self.subTest(source=source):
                self.assertEqual(len(non_release_sources({}, _lock(source))), 1)

    def test_missing_package_fails(self) -> None:
        """A lock without the middleware fails."""
        self.assertEqual(len(non_release_sources({}, {"package": []})), 1)


if __name__ == "__main__":
    unittest.main()
