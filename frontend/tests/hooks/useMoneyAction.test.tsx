import { onlineManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { PropsWithChildren } from 'react';

import {
  AutoRunHoldProvider,
  useAutoRunHold,
} from '../../context/AutoRunHoldProvider';
import { useMoneyAction } from '../../hooks/useMoneyAction';
import { TransferOutcome, TransferResult } from '../../types/Transfer';
import { makeTransferResult } from '../helpers/factories';
import { createQueryClientWrapper } from '../helpers/queryClient';

const mockUpdateBalances = jest.fn().mockResolvedValue(undefined);
const mockRefetchRequirements = jest.fn().mockResolvedValue([]);

jest.mock('../../hooks/useBalanceContext', () => ({
  useBalanceContext: () => ({ updateBalances: mockUpdateBalances }),
}));
jest.mock('../../hooks/useBalanceAndRefillRequirementsContext', () => ({
  useBalanceAndRefillRequirementsContext: () => ({
    refetch: mockRefetchRequirements,
  }),
}));

const QueryWrapper = createQueryClientWrapper();
const wrapper = ({ children }: PropsWithChildren) => (
  <QueryWrapper>
    <AutoRunHoldProvider>{children}</AutoRunHoldProvider>
  </QueryWrapper>
);

const renderAction = (options?: { holdsAutoRun?: boolean }) =>
  renderHook(
    () => ({ action: useMoneyAction(options), autoRunHold: useAutoRunHold() }),
    { wrapper },
  );

const OUTCOMES: TransferOutcome[] = ['sent', 'not_sent', 'unknown'];

const deferred = () => {
  let resolve: (result: TransferResult) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<TransferResult>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { send: jest.fn(() => promise), resolve, reject };
};

describe('useMoneyAction', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => onlineManager.setOnline(true));

  it.each(OUTCOMES)(
    'keeps a %s result, reads the balances again once, and resets',
    async (outcome) => {
      const { result } = renderAction();
      const reply = makeTransferResult({ outcome });
      await act(async () => {
        await result.current.action.run({
          requested: [],
          send: async () => reply,
        });
      });

      expect(result.current.action.state).toEqual({
        step: outcome,
        result: reply,
      });
      expect(mockUpdateBalances).toHaveBeenCalledTimes(1);
      expect(mockRefetchRequirements).toHaveBeenCalledTimes(1);

      act(() => result.current.action.reset());
      expect(result.current.action.state).toEqual({ step: 'idle' });
      expect(result.current.action.request).toBeNull();
    },
  );

  it('sends one request on a double click', async () => {
    const { result } = renderAction();
    const { send, resolve } = deferred();
    await act(async () => {
      result.current.action.run({ requested: [], send });
      result.current.action.run({ requested: [], send });
    });
    await act(async () => resolve(makeTransferResult()));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends at once while the computer is offline, and never again by itself', async () => {
    onlineManager.setOnline(false);
    const { result } = renderAction();
    const send = jest
      .fn()
      .mockResolvedValue(makeTransferResult({ outcome: 'unknown' }));
    await act(async () => {
      await result.current.action.run({ requested: [], send });
    });
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => onlineManager.setOnline(true));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(OUTCOMES)('holds Auto-run until the %s outcome', async (outcome) => {
    const { result } = renderAction({ holdsAutoRun: true });
    const { send, resolve } = deferred();
    await act(async () => {
      result.current.action.run({ requested: [], send });
    });
    expect(result.current.autoRunHold.isHeld()).toBe(true);

    await act(async () => resolve(makeTransferResult({ outcome })));
    expect(result.current.autoRunHold.isHeld()).toBe(false);
  });

  it('lets Auto-run go and returns to idle when the request throws', async () => {
    const { result } = renderAction({ holdsAutoRun: true });
    const { send, reject } = deferred();
    let run: Promise<unknown> = Promise.resolve();
    await act(async () => {
      run = result.current.action.run({ requested: [], send });
      run.catch(() => {});
    });
    await act(async () => reject(new Error('refused')));
    await expect(run).rejects.toThrow('refused');
    expect(result.current.autoRunHold.isHeld()).toBe(false);
    expect(result.current.action.state).toEqual({ step: 'idle' });
  });

  it('waits for a running Auto-run attempt before it sends', async () => {
    const { result } = renderAction({ holdsAutoRun: true });
    let endAttempt: () => void = () => {};
    result.current.autoRunHold.trackAttempt(
      () =>
        new Promise<void>((resolve) => {
          endAttempt = resolve;
        }),
    );
    const send = jest.fn().mockResolvedValue(makeTransferResult());
    await act(async () => {
      result.current.action.run({ requested: [], send });
    });
    expect(result.current.action.state).toEqual({ step: 'in_progress' });
    expect(send).not.toHaveBeenCalled();

    await act(async () => endAttempt());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('leaves Auto-run alone when it need not wait', async () => {
    const { result } = renderAction();
    const { send } = deferred();
    await act(async () => {
      result.current.action.run({ requested: [], send });
    });
    expect(result.current.autoRunHold.isHeld()).toBe(false);
  });
});
