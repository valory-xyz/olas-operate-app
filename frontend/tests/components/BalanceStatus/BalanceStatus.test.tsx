import { act, fireEvent, render, screen } from '@testing-library/react';

import {
  BalanceAmount,
  BalanceGuardedButton,
  BalanceStatusAlert,
} from '../../../components/BalanceStatus';
import { makeBalanceStatus } from '../../helpers/factories';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const NEVER_READ = makeBalanceStatus({ status: 'never_read', readAt: null });
const OLD = makeBalanceStatus({ status: 'old' });
const FRESH = makeBalanceStatus();

describe('BalanceStatusAlert', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  it('says that the balances never loaded', () => {
    render(<BalanceStatusAlert balance={NEVER_READ} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your balances. Check your connection.',
    );
  });

  it('says from when old amounts are, in local time', () => {
    render(<BalanceStatusAlert balance={OLD} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pearl is updating your balances. The amounts below are from Jul 7, 2:02 PM.',
    );
  });

  it('shows nothing while the first read runs, or once it worked', () => {
    const { rerender } = render(
      <BalanceStatusAlert balance={{ ...NEVER_READ, isLoading: true }} />,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<BalanceStatusAlert balance={FRESH} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['old', OLD],
    ['never read', NEVER_READ],
  ])(
    'shows "Balances updated" for 2 seconds after a good read of %s balances',
    (_, before) => {
      const { rerender } = render(<BalanceStatusAlert balance={before} />);
      rerender(<BalanceStatusAlert balance={FRESH} />);
      expect(screen.getByRole('alert')).toHaveTextContent('Balances updated');

      advance(1999);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      advance(1);
      advance(300);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('goes back to the old alert when a read fails again meanwhile', () => {
    const { rerender } = render(<BalanceStatusAlert balance={OLD} />);
    rerender(<BalanceStatusAlert balance={FRESH} />);
    rerender(<BalanceStatusAlert balance={OLD} />);
    advance(5000);
    expect(screen.getByRole('alert')).toHaveTextContent('Pearl is updating');
  });
});

describe('BalanceAmount', () => {
  it('shows "Updating..." instead of an amount never read', () => {
    render(<BalanceAmount balance={NEVER_READ}>0</BalanceAmount>);
    expect(screen.getByText('Updating...')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('tells on hover from when an old amount is', async () => {
    render(<BalanceAmount balance={OLD}>40</BalanceAmount>);
    expect(screen.getByText('40')).toHaveAttribute('data-old', 'true');
    fireEvent.mouseEnter(screen.getByText('40'));
    expect(await screen.findByText('As of Jul 7, 2:02 PM')).toBeInTheDocument();
  });

  it('shows a current amount as it is', () => {
    render(<BalanceAmount balance={FRESH}>40</BalanceAmount>);
    expect(screen.getByText('40')).toHaveAttribute('data-old', 'false');
  });
});

describe('BalanceGuardedButton', () => {
  const onClick = jest.fn();
  beforeEach(() => jest.clearAllMocks());

  const getButton = () => screen.getByRole('button', { name: 'Go' });

  it.each([
    [
      'withdraw' as const,
      NEVER_READ,
      'Pearl couldn’t load your Gnosis balances.\nYou can withdraw as soon as they load.',
    ],
    [
      'withdraw' as const,
      OLD,
      'Pearl is updating your Gnosis balances.\nYou can continue once the update is done.',
    ],
    [
      'fund_agent' as const,
      NEVER_READ,
      'Pearl couldn’t load your Gnosis balances. You can continue as soon as they load.',
    ],
    [
      'fund_agent' as const,
      OLD,
      'Pearl is updating your Gnosis balances. You can continue once the update is done.',
    ],
  ])(
    'explains why %s has to wait, then works again',
    (action, balance, text) => {
      const { rerender } = render(
        <BalanceGuardedButton guard={{ balance, action }} onClick={onClick}>
          Go
        </BalanceGuardedButton>,
      );
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      fireEvent.click(getButton());
      expect(screen.getByRole('tooltip').textContent).toBe(text);
      expect(onClick).not.toHaveBeenCalled();

      rerender(
        <BalanceGuardedButton
          guard={{ balance: FRESH, action }}
          onClick={onClick}
        >
          Go
        </BalanceGuardedButton>,
      );
      fireEvent.click(getButton());
      expect(onClick).toHaveBeenCalledTimes(1);
    },
  );
});
