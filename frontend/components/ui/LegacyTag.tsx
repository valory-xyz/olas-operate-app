import { NoShrinkTag } from "./BetaTag";
import { Tooltip } from "./tooltips";

const LEGACY_TOOLTIP = (
  <>
    This agent is still maintained.
    <br />
    It&apos;s no longer actively developed.
  </>
);

/** Gray "Legacy" pill with an explanatory tooltip, rendered next to an agent name. */
export const LegacyTag = () => (
  <Tooltip title={LEGACY_TOOLTIP}>
    <NoShrinkTag bordered={false} className="m-0">
      Legacy
    </NoShrinkTag>
  </Tooltip>
);
