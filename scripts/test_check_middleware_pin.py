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
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from typing import Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from check_middleware_pin import PACKAGE, main, non_release_sources  # noqa: E402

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

    def test_another_packages_uv_source_is_ignored(self) -> None:
        """Only the middleware's own uv source counts."""
        pyproject = {"tool": {"uv": {"sources": {"other": {"git": "https://github.com/x/other.git"}}}}}
        self.assertEqual(non_release_sources(pyproject, _lock(REGISTRY)), [])

    def test_missing_package_fails(self) -> None:
        """A lock without the middleware fails."""
        self.assertEqual(len(non_release_sources({}, {"package": []})), 1)


GIT_PYPROJECT = f"""
[tool.uv.sources]
{PACKAGE} = {{ git = "https://github.com/valory-xyz/olas-operate-middleware.git", rev = "abc" }}
"""
GIT_LOCK = f"""
[[package]]
name = "{PACKAGE}"
source = {{ git = "https://github.com/valory-xyz/olas-operate-middleware.git?rev=abc#abc" }}
"""
REGISTRY_LOCK = f"""
[[package]]
name = "{PACKAGE}"
source = {{ registry = "https://pypi.org/simple" }}
"""


class TestMain(unittest.TestCase):
    """main, reading the repo's pyproject.toml and uv.lock."""

    def _run(self, pyproject: str, lock: str) -> Tuple[Optional[int], str]:
        """Run main on these files; return its exit code (None when it returns) and stderr."""
        stderr = StringIO()
        with tempfile.TemporaryDirectory() as root:
            (Path(root) / "pyproject.toml").write_text(pyproject, encoding="utf-8")
            (Path(root) / "uv.lock").write_text(lock, encoding="utf-8")
            with redirect_stdout(StringIO()), redirect_stderr(stderr):
                try:
                    main(Path(root))
                except SystemExit as exit_:
                    return exit_.code, stderr.getvalue()
        return None, stderr.getvalue()

    def test_git_pin_exits_1_naming_both_files(self) -> None:
        """A git-pinned middleware exits 1 and names pyproject.toml and uv.lock."""
        code, stderr = self._run(GIT_PYPROJECT, GIT_LOCK)
        self.assertEqual(code, 1)
        self.assertIn("pyproject.toml [tool.uv.sources]", stderr)
        self.assertIn(f"uv.lock {PACKAGE}", stderr)

    def test_registry_release_passes(self) -> None:
        """A registry middleware with no uv source returns normally."""
        self.assertEqual(self._run("[project]\nname = 'x'\n", REGISTRY_LOCK), (None, ""))

if __name__ == "__main__":
    unittest.main()
