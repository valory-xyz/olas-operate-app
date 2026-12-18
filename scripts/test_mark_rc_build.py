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

import importlib.util
import io
import re
import os
import sys
import tempfile
import unittest
from contextlib import chdir, redirect_stderr, redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from mark_rc_build import MARKER, RC_TAG_PATTERN, main, mark_rc_build  # noqa: E402



def _middleware_installed() -> bool:
    """find_spec raises, rather than returning None, when no `operate` package is importable."""
    try:
        return importlib.util.find_spec("operate.constants") is not None
    except ModuleNotFoundError:
        return False


# Outside CI a bare `python3` may lack the middleware; in CI the cross-check must run.
MIDDLEWARE_INSTALLED = _middleware_installed()
IN_CI = bool(os.environ.get("CI"))
RUN_CROSS_CHECK = MIDDLEWARE_INSTALLED or IN_CI

ADD_MARKER = "--add-data pearl_rc_build:."
REPO_ROOT = Path(__file__).resolve().parent.parent
RELEASE_WORKFLOWS = [
    REPO_ROOT / ".github" / "workflows" / name
    for name in ("release_linux.yml", "release_mac.yml", "release_win.yml")
]
# Windows builds the bundle through `make build`, which passes the arguments on.
PYINSTALLER_CALLS = {
    "release_linux.yml": "--name pearl_${{ env.OS_ARCH }} ${PYINSTALLER_RC_ARGS}",
    "release_mac.yml": "--name pearl_${{ env.OS_ARCH }} ${PYINSTALLER_RC_ARGS}",
}
GATED_MARK_STEP = "if: steps.rc_tag.outputs.is_rc == 'true'"
WORKFLOW_RC_CHECK = re.compile(r'\[\[ "\$RELEASE_TAG" =~ (\S+) \]\]')


class MarkRcBuildTest(unittest.TestCase):
    """mark_rc_build and main: only an RC tag's bundle gets the marker."""

    def test_rc_tag_adds_the_marker(self) -> None:
        """The marker the middleware looks for is created and added at the bundle root."""
        for tag in ("v1.17.0-rc1", "v10.0.12-rc23"):
            with self.subTest(tag=tag), tempfile.TemporaryDirectory() as tmp:
                self.assertEqual(mark_rc_build(tag, Path(tmp)), ADD_MARKER)
                self.assertTrue((Path(tmp) / "pearl_rc_build").is_file())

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
                self.assertEqual(mark_rc_build(tag, Path(tmp)), "")
                self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_main_prints_only_the_arguments_on_stdout(self) -> None:
        """The workflows read stdout into PYINSTALLER_RC_ARGS."""
        for tag, expected, marked in (
            ("v1.17.0-rc1", ADD_MARKER + "\n", True),
            ("v1.17.0", "\n", False),
        ):
            with self.subTest(tag=tag), tempfile.TemporaryDirectory() as tmp:
                stdout, stderr = io.StringIO(), io.StringIO()
                with chdir(tmp), redirect_stdout(stdout), redirect_stderr(stderr):
                    main(["mark_rc_build.py", tag])
                self.assertEqual(stdout.getvalue(), expected)
                self.assertIn(tag, stderr.getvalue())
                self.assertEqual((Path(tmp) / "pearl_rc_build").is_file(), marked)

    def test_release_workflows_gate_and_pass_the_marker(self) -> None:
        """A workflow that drifts from RC_TAG_PATTERN, or drops the hand-off, ships an RC bundle without the marker."""
        texts = {workflow.name: workflow.read_text("utf-8") for workflow in RELEASE_WORKFLOWS}
        checks = {name: WORKFLOW_RC_CHECK.findall(text) for name, text in texts.items()}
        workflows_with_rc_check = {name for name, found in checks.items() if found}
        if not workflows_with_rc_check and not IN_CI:
            self.skipTest("no release workflow has the RC check yet")
        self.assertEqual(
            workflows_with_rc_check, set(texts), "every release workflow needs the RC check"
        )
        for name, text in texts.items():
            with self.subTest(workflow=name):
                self.assertEqual(checks[name], [f"^{RC_TAG_PATTERN.pattern}$"])
                self.assertIn("id: rc_tag", text)
                self.assertIn(GATED_MARK_STEP, text)
                if name in PYINSTALLER_CALLS:
                    self.assertIn(PYINSTALLER_CALLS[name], text)

    def test_makefile_passes_the_marker_to_the_windows_bundle(self) -> None:
        """release_win.yml has no PyInstaller call of its own to check."""
        makefile = (REPO_ROOT / "Makefile").read_text("utf-8")
        self.assertIn("--name pearl_win $(PYINSTALLER_RC_ARGS)", makefile)

    @unittest.skipUnless(RUN_CROSS_CHECK, "olas-operate-middleware not installed")
    def test_marker_is_the_pinned_middlewares(self) -> None:
        """Against the installed middleware."""
        constants = importlib.import_module("operate.constants")
        self.assertEqual(constants.RC_BUILD_MARKER, MARKER)


if __name__ == "__main__":
    unittest.main()
