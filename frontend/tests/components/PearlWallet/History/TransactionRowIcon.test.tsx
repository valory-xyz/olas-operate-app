import { render } from '@testing-library/react';

import { TransactionRowIcon } from '../../../../components/PearlWallet/History/TransactionRowIcon';
import { FUNDS_CATEGORY } from '../../../../types/TransactionHistory';

describe('TransactionRowIcon', () => {
  it('draws the agent execution-costs row with the cash register on the blue palette (rows 85a-85c)', () => {
    const { container } = render(
      <TransactionRowIcon category={FUNDS_CATEGORY.AGENT_SAFE_TO_AGENT_EOA} />,
    );
    const glyph = container.querySelector('svg') as SVGElement;
    const circle = glyph.parentElement as HTMLElement;

    // tabler cash-register's dollar-sign stroke
    expect(glyph.querySelector('path[d="M19 21v1m0 -8v1"]')).toBeTruthy();
    expect(getComputedStyle(circle).background).toBe('rgb(235, 237, 255)');
    expect(getComputedStyle(circle).color).toBe('rgb(0, 22, 178)');
  });
});
