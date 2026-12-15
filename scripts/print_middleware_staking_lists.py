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

"""Print the pinned middleware's staking programmes and retired ids per chain, as JSON."""

import json

from operate.ledger.profiles import RETIRED_STAKING_PROGRAMS, STAKING


def main() -> None:
    """Print `{chain: {"programs": [...], "retired": [...]}}` to stdout."""
    print(
        json.dumps(
            {
                chain.value: {
                    "programs": sorted(programs),
                    "retired": sorted(RETIRED_STAKING_PROGRAMS.get(chain, frozenset())),
                }
                for chain, programs in STAKING.items()
            }
        )
    )


if __name__ == "__main__":
    main()
