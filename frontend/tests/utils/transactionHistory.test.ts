import { EvmChainIdMap } from '../../constants/chains';
import {
  computeIsDataDelayed,
  indexerStatusToSubgraphMeta,
  isOlasAgentToMaster,
  nestAgentFundingLegsV2,
  normalizeAgentTransactionHistoryResponseSqd,
  normalizeAgentTransactionHistoryResponseV2,
  normalizeFundsMovementV2,
  normalizeTransactionHistoryResponseSqd,
  normalizeTransactionHistoryResponseV2,
} from '../../utils/transactionHistory';
import {
  makeAgentFundingEventHeaderV2,
  makeAgentFundingEventV2,
  makeAgentFundingLegV2,
  makeAgentTransactionHistoryResponseSqd,
  makeAgentTransactionHistoryResponseV2,
  makeBondMovementV2,
  makeFundsMovement,
  makeFundsMovementV2,
  makeIndexerStatus,
  makeServiceRefV2,
  makeSubgraphMeta,
  makeTransactionHistoryResponseSqd,
  makeTransactionHistoryResponseV2,
  MOCK_OLAS_TOKEN_ADDRESS,
  MOCK_TX_HASH_1,
  MOCK_USDC_E_TOKEN_ADDRESS,
} from '../helpers/factories';

describe('isOlasAgentToMaster', () => {
  it('flags an OLAS AGENT_TO_MASTER transfer on a known chain', () => {
    expect(
      isOlasAgentToMaster(
        makeFundsMovement({
          category: 'AGENT_TO_MASTER',
          token: MOCK_OLAS_TOKEN_ADDRESS,
        }),
        EvmChainIdMap.Gnosis,
      ),
    ).toBe(true);
  });

  it('does not flag a non-OLAS AGENT_TO_MASTER transfer', () => {
    expect(
      isOlasAgentToMaster(
        makeFundsMovement({
          category: 'AGENT_TO_MASTER',
          token: MOCK_USDC_E_TOKEN_ADDRESS,
        }),
        EvmChainIdMap.Gnosis,
      ),
    ).toBe(false);
  });

  it('does not flag OLAS transfers in other categories', () => {
    expect(
      isOlasAgentToMaster(
        makeFundsMovement({
          category: 'MASTER_TO_AGENT',
          token: MOCK_OLAS_TOKEN_ADDRESS,
        }),
        EvmChainIdMap.Gnosis,
      ),
    ).toBe(false);
  });

  it('returns false when the chain is unknown', () => {
    expect(
      isOlasAgentToMaster(
        makeFundsMovement({
          category: 'AGENT_TO_MASTER',
          token: MOCK_OLAS_TOKEN_ADDRESS,
        }),
        undefined,
      ),
    ).toBe(false);
  });
});

describe('computeIsDataDelayed', () => {
  const nowSeconds = () => Math.floor(Date.now() / 1000);

  it('returns false when meta is null/undefined', () => {
    expect(computeIsDataDelayed(null)).toBe(false);
    expect(computeIsDataDelayed(undefined)).toBe(false);
  });

  it('returns false when the indexed head is recent', () => {
    expect(
      computeIsDataDelayed(
        makeSubgraphMeta({
          block: { number: 1, timestamp: nowSeconds() - 60 },
        }),
      ),
    ).toBe(false);
  });

  it('returns true when the indexed head is ≥12h behind wall-clock', () => {
    expect(
      computeIsDataDelayed(
        makeSubgraphMeta({
          block: { number: 1, timestamp: nowSeconds() - 13 * 3600 },
        }),
      ),
    ).toBe(true);
  });

  it('returns false when the block timestamp is missing', () => {
    expect(
      computeIsDataDelayed(
        makeSubgraphMeta({ block: { number: 1, timestamp: null } }),
      ),
    ).toBe(false);
  });
});

describe('normalizeFundsMovementV2', () => {
  it('maps service refs so domain service.id is the numeric serviceId', () => {
    const normalized = normalizeFundsMovementV2(
      makeFundsMovementV2({
        category: 'MASTER_TO_AGENT',
        agentSafe: {
          id: '0xagentsafe',
          service: makeServiceRefV2({ id: '0x7802', serviceId: '632' }),
        },
        service: makeServiceRefV2({ id: '0x7802', serviceId: '632' }),
      }),
    );

    expect(normalized?.agentSafe?.service?.id).toBe('632');
    expect(normalized?.service?.id).toBe('632');
  });

  it('preserves agentIds and null refs', () => {
    const normalized = normalizeFundsMovementV2(
      makeFundsMovementV2({
        agentSafe: { id: '0xagentsafe', service: null },
      }),
    );

    expect(normalized?.agentSafe).toEqual({ id: '0xagentsafe', service: null });
    expect(normalized?.service).toBeUndefined();
  });

  it('drops AGENT_OLAS_TO_MASTER rows (server-split reward sweeps)', () => {
    expect(
      normalizeFundsMovementV2(
        makeFundsMovementV2({
          category: 'AGENT_OLAS_TO_MASTER',
          token: MOCK_OLAS_TOKEN_ADDRESS,
        }),
      ),
    ).toBeNull();
  });
});

describe('normalizeTransactionHistoryResponseV2', () => {
  it('merges bondMovements into fundsMovements sorted by timestamp desc', () => {
    const normalized = normalizeTransactionHistoryResponseV2(
      makeTransactionHistoryResponseV2({
        fundsMovements: [
          makeFundsMovementV2({ id: 'funding', blockTimestamp: '100' }),
        ],
        bondMovements: [
          makeBondMovementV2({ id: 'bond', blockTimestamp: '200' }),
        ],
      }),
    );

    expect(normalized.fundsMovements.map((m) => m.id)).toEqual([
      'bond',
      'funding',
    ]);
    expect(normalized.fundsMovements[0].bondType).toBe('AGENT_BOND');
    expect(normalized.fundsMovements[0].category).toBe('SERVICE_BOND_DEPOSIT');
  });

  it('nests the flat legs into their funding events and passes through meta/masterSafe', () => {
    const event = makeAgentFundingEventHeaderV2();
    const response = makeTransactionHistoryResponseV2({
      agentFundingEvents: [event],
      agentFundingLegs: [
        makeAgentFundingLegV2(event.id, { id: 'safe-leg' }),
        makeAgentFundingLegV2('another-event', { id: 'other-leg' }),
        makeAgentFundingLegV2(event.id, { id: 'signer-leg' }),
      ],
    });

    const consoleError = jest.spyOn(console, 'error');

    const normalized = normalizeTransactionHistoryResponseV2(response);

    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
    expect(normalized.agentFundingEvents).toHaveLength(1);
    const [{ transfers }] = normalized.agentFundingEvents;
    expect(transfers.map((t) => t.id)).toEqual(['safe-leg', 'signer-leg']);
    expect(transfers[0].agentSafe?.service?.id).toBe('42');
    expect(transfers[0]).not.toHaveProperty('agentFundingEvent');
    expect(normalized.masterSafe).toEqual(response.masterSafe);
    expect(normalized._meta).toEqual(response._meta);
  });
});

describe('nestAgentFundingLegsV2', () => {
  // Safe and Agent Signer native legs plus an OLAS leg of one funding.
  const event = makeAgentFundingEventHeaderV2({
    totalNativeAmount: '300',
    totalOlasAmount: '5',
  });
  const safeLeg = makeAgentFundingLegV2(event.id, {
    id: 'safe',
    token: null,
    amount: '100',
  });
  const signerLeg = makeAgentFundingLegV2(event.id, {
    id: 'signer',
    token: null,
    amount: '200',
  });
  const olasLeg = makeAgentFundingLegV2(event.id, {
    id: 'olas',
    token: MOCK_OLAS_TOKEN_ADDRESS,
    amount: '5',
  });

  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => consoleError.mockRestore());

  it('keeps an event whose legs add up to its native and OLAS totals', () => {
    const nested = nestAgentFundingLegsV2(
      [event],
      [safeLeg, olasLeg, signerLeg],
    );

    expect(nested[0].transfers.map((t) => t.id)).toEqual([
      'safe',
      'olas',
      'signer',
    ]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('keeps a leg in a token other than native and OLAS', () => {
    const usdcLeg = makeAgentFundingLegV2(event.id, {
      id: 'usdc',
      token: MOCK_USDC_E_TOKEN_ADDRESS,
      amount: '16000000',
    });

    const nested = nestAgentFundingLegsV2(
      [event],
      [safeLeg, olasLeg, usdcLeg, signerLeg],
    );

    expect(nested[0].transfers.map((t) => t.id)).toEqual([
      'safe',
      'olas',
      'usdc',
      'signer',
    ]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('drops, and logs, an event with zero totals and no legs', () => {
    const stablecoinOnly = makeAgentFundingEventHeaderV2({
      totalNativeAmount: '0',
      totalOlasAmount: '0',
    });

    expect(nestAgentFundingLegsV2([stablecoinOnly], [])).toEqual([]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it('keeps a complete event of another tx when one tx is incomplete', () => {
    const otherTx = makeAgentFundingEventHeaderV2({
      txHash: MOCK_TX_HASH_1,
      totalNativeAmount: '50',
      totalOlasAmount: '0',
    });

    const nested = nestAgentFundingLegsV2(
      [event, otherTx],
      [
        safeLeg,
        olasLeg,
        makeAgentFundingLegV2(otherTx.id, { token: null, amount: '50' }),
      ],
    );

    expect(nested.map((e) => e.id)).toEqual([otherTx.id]);
    expect(consoleError).toHaveBeenCalledWith(
      expect.not.stringContaining(MOCK_TX_HASH_1.toLowerCase()),
    );
  });

  it('drops a complete event that shares its tx with an incomplete one', () => {
    const otherService = makeAgentFundingEventHeaderV2({
      id: `${event.id}-other-service`,
      totalNativeAmount: '50',
      totalOlasAmount: '0',
    });

    const nested = nestAgentFundingLegsV2(
      [event, otherService],
      [
        safeLeg,
        olasLeg,
        makeAgentFundingLegV2(otherService.id, {
          token: null,
          amount: '50',
        }),
      ],
    );

    expect(nested).toEqual([]);
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining(event.txHash.toLowerCase()),
    );
  });

  it.each([
    { missing: 'every leg', legs: [] },
    { missing: 'the Agent Signer leg', legs: [safeLeg, olasLeg] },
    { missing: 'the OLAS leg', legs: [safeLeg, signerLeg] },
  ])('drops, and logs, an event missing $missing', ({ legs }) => {
    expect(nestAgentFundingLegsV2([event], legs)).toEqual([]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
});

describe('normalizeAgentTransactionHistoryResponseV2', () => {
  it('normalizes rows and drops sweep categories', () => {
    const normalized = normalizeAgentTransactionHistoryResponseV2(
      makeAgentTransactionHistoryResponseV2({
        fundsMovements: [
          makeFundsMovementV2({
            id: 'kept',
            category: 'AGENT_TO_MASTER',
            token: MOCK_USDC_E_TOKEN_ADDRESS,
            service: makeServiceRefV2(),
          }),
          makeFundsMovementV2({
            id: 'dropped',
            category: 'AGENT_OLAS_TO_MASTER',
            token: MOCK_OLAS_TOKEN_ADDRESS,
          }),
        ],
      }),
    );

    expect(normalized.fundsMovements.map((m) => m.id)).toEqual(['kept']);
    expect(normalized.fundsMovements[0].service?.id).toBe('42');
  });
});

describe('indexerStatusToSubgraphMeta', () => {
  it('maps the BigInt-string status onto the numeric SubgraphMeta shape', () => {
    // Factory defaults are chosen to line up, so the whole shape can be
    // asserted in one go — including the synthesized hasIndexingErrors.
    expect(indexerStatusToSubgraphMeta(makeIndexerStatus())).toEqual(
      makeSubgraphMeta(),
    );
  });

  it('coerces real squid values (decimal strings) to numbers', () => {
    expect(
      indexerStatusToSubgraphMeta(
        makeIndexerStatus({
          blockNumber: '93780236',
          blockTimestamp: '1789375387',
        }),
      ),
    ).toEqual({
      block: { number: 93_780_236, timestamp: 1_789_375_387 },
      hasIndexingErrors: false,
    });
  });

  it('passes null through', () => {
    expect(indexerStatusToSubgraphMeta(null)).toBeNull();
  });

  it('feeds computeIsDataDelayed without any change to that helper', () => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const fresh = indexerStatusToSubgraphMeta(
      makeIndexerStatus({ blockTimestamp: `${nowSeconds - 60}` }),
    );
    const stale = indexerStatusToSubgraphMeta(
      makeIndexerStatus({ blockTimestamp: `${nowSeconds - 13 * 3600}` }),
    );

    expect(computeIsDataDelayed(fresh)).toBe(false);
    expect(computeIsDataDelayed(stale)).toBe(true);
  });
});

describe('normalizeTransactionHistoryResponseSqd', () => {
  it('normalizes like v2 (bond merge, sweep drop, serviceId) and maps meta', () => {
    const normalized = normalizeTransactionHistoryResponseSqd(
      makeTransactionHistoryResponseSqd({
        fundsMovements: [
          makeFundsMovementV2({
            id: 'funding',
            category: 'MASTER_TO_AGENT',
            blockTimestamp: '100',
            service: makeServiceRefV2({ id: '272', serviceId: '272' }),
          }),
          makeFundsMovementV2({
            id: 'sweep',
            category: 'AGENT_OLAS_TO_MASTER',
            token: MOCK_OLAS_TOKEN_ADDRESS,
            blockTimestamp: '150',
          }),
        ],
        bondMovements: [
          makeBondMovementV2({ id: 'bond', blockTimestamp: '200' }),
        ],
        agentFundingEvents: [makeAgentFundingEventV2()],
      }),
    );

    expect(normalized.fundsMovements.map((m) => m.id)).toEqual([
      'bond',
      'funding',
    ]);
    expect(normalized.fundsMovements[0].bondType).toBe('AGENT_BOND');
    expect(normalized.fundsMovements[1].service?.id).toBe('272');
    expect(
      normalized.agentFundingEvents[0].transfers[0].agentSafe?.service?.id,
    ).toBe('42');
    expect(normalized._meta).toEqual(makeSubgraphMeta());
    // The raw indexerStatus must not leak into the domain shape.
    expect(normalized).not.toHaveProperty('indexerStatus');
  });

  it('yields a null _meta when the squid has no status row', () => {
    const normalized = normalizeTransactionHistoryResponseSqd(
      makeTransactionHistoryResponseSqd({ indexerStatus: null }),
    );

    expect(normalized._meta).toBeNull();
    expect(computeIsDataDelayed(normalized._meta)).toBe(false);
  });
});

describe('normalizeAgentTransactionHistoryResponseSqd', () => {
  it('normalizes rows, drops sweeps, and maps meta', () => {
    const normalized = normalizeAgentTransactionHistoryResponseSqd(
      makeAgentTransactionHistoryResponseSqd({
        fundsMovements: [
          makeFundsMovementV2({
            id: 'kept',
            category: 'MASTER_TO_AGENT',
            token: MOCK_USDC_E_TOKEN_ADDRESS,
            service: makeServiceRefV2(),
          }),
          makeFundsMovementV2({
            id: 'dropped',
            category: 'AGENT_OLAS_TO_MASTER',
            token: MOCK_OLAS_TOKEN_ADDRESS,
          }),
        ],
      }),
    );

    expect(normalized.fundsMovements.map((m) => m.id)).toEqual(['kept']);
    expect(normalized.fundsMovements[0].service?.id).toBe('42');
    expect(normalized._meta).toEqual(makeSubgraphMeta());
    expect(normalized).not.toHaveProperty('indexerStatus');
  });
});
