import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, PropsWithChildren } from 'react';

import { MechType } from '../../config/mechs';
import { AgentMap } from '../../constants/agent';
import { EvmChainIdMap } from '../../constants/chains';
import { REACT_QUERY_KEYS } from '../../constants/reactQueryKeys';
import {
  PrestartCheckFailedError,
  useStartService,
} from '../../hooks/useStartService';
import { ServicesService } from '../../service/Services';
import { Service } from '../../types/Service';
import {
  enableWithdrawalOnlyMode,
  isInWithdrawalOnlyMode,
  updateServiceIfNeeded,
} from '../../utils/service';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  DEFAULT_STAKING_PROGRAM_ID,
  makeFailedPrestartCheck,
  MOCK_SERVICE_CONFIG_ID_2,
  SECOND_STAKING_PROGRAM_ID,
  TRADER_SERVICE_HASH,
  TRADER_SERVICE_NAME,
} from '../helpers/factories';
import { createTestQueryClient } from '../helpers/queryClient';

jest.mock('../../service/Services', () => ({
  ServicesService: {
    startService: jest.fn(),
    createService: jest.fn(),
    getPrestartCheck: jest.fn(),
  },
}));

jest.mock('../../utils/service', () => ({
  enableWithdrawalOnlyMode: jest.fn(),
  isInWithdrawalOnlyMode: jest.fn(),
  updateServiceIfNeeded: jest.fn(),
}));
const mockStoreSet = jest.fn();
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ store: { set: mockStoreSet } }),
}));

jest.mock('../../config/stakingPrograms', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const factories = require('../helpers/factories');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { EvmChainIdMap: chains } = require('../../constants/chains');
  return {
    STAKING_PROGRAMS: {
      [chains.Gnosis]: {
        [factories.DEFAULT_STAKING_PROGRAM_ID]: {
          mechType: MechType.Marketplace,
        },
        [factories.SECOND_STAKING_PROGRAM_ID]: { mechType: MechType.Agent },
      },
    },
  };
});
jest.mock('../../constants/serviceTemplates', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const factories = require('../helpers/factories');
  return {
    SERVICE_TEMPLATES: [
      {
        agentType: AgentMap.PredictTrader,
        hash: factories.TRADER_SERVICE_HASH,
        name: factories.TRADER_SERVICE_NAME,
      },
      {
        agentType: AgentMap.Modius,
        hash: factories.MODIUS_SERVICE_HASH,
        name: factories.MODIUS_SERVICE_NAME,
      },
    ],
  };
});

const mockStartService = ServicesService.startService as jest.Mock;
const mockCreateService = ServicesService.createService as jest.Mock;
const mockGetPrestartCheck = ServicesService.getPrestartCheck as jest.Mock;

const PASSED = { status: 'passed', issues: [] };

const renderStartService = (queryClient = createTestQueryClient()) =>
  renderHook(() => useStartService(), {
    wrapper: ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client: queryClient }, children),
  });

const mockUpdateServiceIfNeeded = updateServiceIfNeeded as jest.Mock;
const mockEnableWithdrawalOnlyMode = enableWithdrawalOnlyMode as jest.Mock;
const mockIsInWithdrawalOnlyMode = isInWithdrawalOnlyMode as jest.Mock;

const mockCreateSafeIfNeeded = jest.fn().mockResolvedValue(undefined);

const existingService = {
  service_config_id: DEFAULT_SERVICE_CONFIG_ID,
} as Service;

const baseInput = {
  agentType: AgentMap.PredictTrader,
  agentConfig: {
    evmHomeChainId: EvmChainIdMap.Gnosis,
    displayName: 'Omenstrat',
    hasPrestartCheck: false,
  },
  createSafeIfNeeded: mockCreateSafeIfNeeded,
} as unknown as Parameters<
  ReturnType<typeof useStartService>['startService']
>[0];

const polystratInput = {
  ...baseInput,
  agentType: AgentMap.Polystrat,
  agentConfig: {
    ...baseInput.agentConfig,
    displayName: 'Polystrat',
    hasPrestartCheck: true,
  },
};

describe('useStartService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStartService.mockResolvedValue(undefined);
    mockCreateService.mockResolvedValue({
      service_config_id: MOCK_SERVICE_CONFIG_ID_2,
    });
    mockUpdateServiceIfNeeded.mockResolvedValue(undefined);
    mockGetPrestartCheck.mockResolvedValue(PASSED);
    mockEnableWithdrawalOnlyMode.mockResolvedValue(undefined);
    mockIsInWithdrawalOnlyMode.mockReturnValue(false);
  });

  it('calls createSafeIfNeeded before anything else', async () => {
    const callOrder: string[] = [];
    mockCreateSafeIfNeeded.mockImplementation(() => {
      callOrder.push('createSafe');
      return Promise.resolve();
    });
    mockUpdateServiceIfNeeded.mockImplementation(() => {
      callOrder.push('updateService');
      return Promise.resolve();
    });
    mockStartService.mockImplementation(() => {
      callOrder.push('startService');
      return Promise.resolve();
    });

    const { result } = renderStartService();
    await result.current.startService({
      ...baseInput,
      service: existingService,
    });

    expect(callOrder[0]).toBe('createSafe');
  });

  describe('existing service path', () => {
    it('updates and starts the existing service', async () => {
      const { result } = renderStartService();
      const returned = await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(mockUpdateServiceIfNeeded).toHaveBeenCalledWith(
        existingService,
        AgentMap.PredictTrader,
        expect.objectContaining({ evmHomeChainId: EvmChainIdMap.Gnosis }),
      );
      expect(mockStartService).toHaveBeenCalledWith(DEFAULT_SERVICE_CONFIG_ID);
      expect(returned).toBe(existingService);
    });

    it('switches to withdrawal-only after the template sync, before the check and start', async () => {
      const callOrder: string[] = [];
      mockUpdateServiceIfNeeded.mockImplementation(async () => {
        callOrder.push('updateService');
      });
      mockEnableWithdrawalOnlyMode.mockImplementation(async () => {
        callOrder.push('withdrawalOnly');
      });
      mockGetPrestartCheck.mockImplementation(async () => {
        callOrder.push('prestartCheck');
        return PASSED;
      });
      mockStartService.mockImplementation(async () => {
        callOrder.push('startService');
      });

      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
        withdrawalOnly: true,
      });

      expect(mockEnableWithdrawalOnlyMode).toHaveBeenCalledWith(
        existingService,
        baseInput.agentType,
      );
      expect(callOrder).toEqual([
        'updateService',
        'withdrawalOnly',
        'prestartCheck',
        'startService',
      ]);
    });

    it('does not start when the withdrawal-only PATCH fails', async () => {
      mockEnableWithdrawalOnlyMode.mockRejectedValueOnce(
        new Error("Couldn't enable withdrawal-only mode"),
      );

      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: existingService,
          withdrawalOnly: true,
        }),
      ).rejects.toThrow("Couldn't enable withdrawal-only mode");

      // Neither a staked start nor its prestart check.
      expect(mockGetPrestartCheck).not.toHaveBeenCalled();
      expect(mockStartService).not.toHaveBeenCalled();
    });

    it("saves only this service's retired program, before the no_staking PATCH", async () => {
      const callOrder: string[] = [];
      mockStoreSet.mockImplementation(async () => {
        callOrder.push('store');
      });
      mockEnableWithdrawalOnlyMode.mockImplementation(async () => {
        callOrder.push('withdrawalOnly');
      });
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        withdrawalOnly: true,
      });

      // A dot path, so other services' saved ids are never rewritten.
      expect(mockStoreSet).toHaveBeenCalledWith(
        `retiredStakingProgramIdByServiceConfigId.${DEFAULT_SERVICE_CONFIG_ID}`,
        DEFAULT_STAKING_PROGRAM_ID,
      );
      expect(callOrder).toEqual(['store', 'withdrawalOnly']);
    });

    it.each([
      ['already withdrawal-only', true, DEFAULT_STAKING_PROGRAM_ID],
      ['given no_staking', false, 'no_staking'],
    ] as const)(
      'does not overwrite the saved program when %s',
      async (_, isWithdrawalOnly, stakingProgramId) => {
        mockIsInWithdrawalOnlyMode.mockReturnValue(isWithdrawalOnly);

        const { result } = renderStartService();
        await result.current.startService({
          ...baseInput,
          service: existingService,
          stakingProgramId,
          withdrawalOnly: true,
        });

        expect(mockStoreSet).not.toHaveBeenCalled();
        expect(mockEnableWithdrawalOnlyMode).toHaveBeenCalled();
      },
    );

    it('refuses withdrawal-only without an existing service', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
          createServiceIfMissing: true,
          withdrawalOnly: true,
        }),
      ).rejects.toThrow('needs an existing');

      expect(mockCreateSafeIfNeeded).not.toHaveBeenCalled();
      expect(mockStartService).not.toHaveBeenCalled();
    });

    it('leaves staking alone by default', async () => {
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(mockEnableWithdrawalOnlyMode).not.toHaveBeenCalled();
    });

    it('does not create a new service when one already exists', async () => {
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(mockCreateService).not.toHaveBeenCalled();
    });
  });

  describe('prestart check', () => {
    it('runs after the update and before the start', async () => {
      const callOrder: string[] = [];
      mockUpdateServiceIfNeeded.mockImplementation(async () => {
        callOrder.push('updateService');
      });
      mockGetPrestartCheck.mockImplementation(async () => {
        callOrder.push('prestartCheck');
        return PASSED;
      });
      mockStartService.mockImplementation(async () => {
        callOrder.push('startService');
      });

      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(callOrder).toEqual([
        'updateService',
        'prestartCheck',
        'startService',
      ]);
      expect(mockGetPrestartCheck).toHaveBeenCalledWith(
        DEFAULT_SERVICE_CONFIG_ID,
      );
    });

    it('starts an agent whose release has no prestart check', async () => {
      mockGetPrestartCheck.mockResolvedValue({
        status: 'not_supported',
        issues: [],
      });
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(mockStartService).toHaveBeenCalledWith(DEFAULT_SERVICE_CONFIG_ID);
    });

    it.each([makeFailedPrestartCheck(), { status: 'error', issues: [] }])(
      'does not start Polystrat when the check is $status',
      async (checkResult) => {
        mockGetPrestartCheck.mockResolvedValue(checkResult);
        const { result } = renderStartService();
        const start = result.current.startService({
          ...polystratInput,
          service: existingService,
        });

        await expect(start).rejects.toBeInstanceOf(PrestartCheckFailedError);
        await expect(start).rejects.toMatchObject({ result: checkResult });
        expect(mockStartService).not.toHaveBeenCalled();
      },
    );

    it('does not start Polystrat when the check request fails', async () => {
      mockGetPrestartCheck.mockRejectedValue(new Error('Failed to fetch'));
      const { result } = renderStartService();

      await expect(
        result.current.startService({
          ...polystratInput,
          service: existingService,
        }),
      ).rejects.toMatchObject({
        result: { status: 'error', issues: [], detail: 'Failed to fetch' },
        message: 'Prestart check error: Failed to fetch',
      });
      expect(mockStartService).not.toHaveBeenCalled();
    });

    it('does not start a non-Polymarket agent on a failed check', async () => {
      mockGetPrestartCheck.mockResolvedValue(makeFailedPrestartCheck());
      const { result } = renderStartService();

      await expect(
        result.current.startService({
          ...baseInput,
          service: existingService,
        }),
      ).rejects.toThrow(PrestartCheckFailedError);
      expect(mockStartService).not.toHaveBeenCalled();
    });

    it.each([
      [
        'an error result',
        () =>
          mockGetPrestartCheck.mockResolvedValue({
            status: 'error',
            issues: [],
          }),
      ],
      [
        'a failed request',
        () =>
          mockGetPrestartCheck.mockRejectedValue(new Error('Failed to fetch')),
      ],
    ])(
      'starts a non-Polymarket agent on %s, logging it',
      async (_, arrange) => {
        const consoleSpy = jest
          .spyOn(console, 'error')
          .mockImplementation(() => {});
        arrange();
        const { result } = renderStartService();

        await result.current.startService({
          ...baseInput,
          service: existingService,
        });

        expect(mockStartService).toHaveBeenCalledWith(
          DEFAULT_SERVICE_CONFIG_ID,
        );
        expect(
          consoleSpy.mock.calls.some(([message]) =>
            String(message).includes("couldn't finish"),
          ),
        ).toBe(true);
        consoleSpy.mockRestore();
      },
    );

    it('starts a new non-Polymarket service on an error result', async () => {
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      mockGetPrestartCheck.mockResolvedValue({ status: 'error', issues: [] });
      const { result } = renderStartService();

      await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
      });

      expect(mockStartService).toHaveBeenCalledWith(MOCK_SERVICE_CONFIG_ID_2);
      expect(
        consoleSpy.mock.calls.some(([message]) =>
          String(message).includes("couldn't finish"),
        ),
      ).toBe(true);
      consoleSpy.mockRestore();
    });

    it('does not start a new service with a prestart check on an error result', async () => {
      mockGetPrestartCheck.mockResolvedValue({ status: 'error', issues: [] });
      const { result } = renderStartService();

      await expect(
        result.current.startService({
          // The mocked templates hold PredictTrader only; the config decides.
          ...baseInput,
          agentConfig: polystratInput.agentConfig,
          service: null,
          createServiceIfMissing: true,
          stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        }),
      ).rejects.toThrow(PrestartCheckFailedError);
      expect(mockStartService).not.toHaveBeenCalled();
    });

    it('keeps the last result for the alerts, per service', async () => {
      const failed = makeFailedPrestartCheck();
      mockGetPrestartCheck.mockResolvedValue(failed);
      const queryClient = createTestQueryClient();
      const { result } = renderStartService(queryClient);

      await expect(
        result.current.startService({ ...baseInput, service: existingService }),
      ).rejects.toThrow(PrestartCheckFailedError);

      expect(
        queryClient.getQueryData(
          REACT_QUERY_KEYS.PRESTART_CHECK_KEY(DEFAULT_SERVICE_CONFIG_ID),
        ),
      ).toEqual(failed);
    });

    it('checks again on the next start after a blocked one', async () => {
      mockGetPrestartCheck.mockResolvedValueOnce(makeFailedPrestartCheck());
      const queryClient = createTestQueryClient();
      const { result } = renderStartService(queryClient);

      await expect(
        result.current.startService({ ...baseInput, service: existingService }),
      ).rejects.toThrow(PrestartCheckFailedError);
      await result.current.startService({
        ...baseInput,
        service: existingService,
      });

      expect(mockGetPrestartCheck).toHaveBeenCalledTimes(2);
      expect(mockStartService).toHaveBeenCalledWith(DEFAULT_SERVICE_CONFIG_ID);
      expect(
        queryClient.getQueryData(
          REACT_QUERY_KEYS.PRESTART_CHECK_KEY(DEFAULT_SERVICE_CONFIG_ID),
        ),
      ).toEqual(PASSED);
    });

    it('checks a new service once it is created, before starting it', async () => {
      mockGetPrestartCheck.mockResolvedValue(makeFailedPrestartCheck());
      const { result } = renderStartService();

      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
          createServiceIfMissing: true,
          stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        }),
      ).rejects.toThrow(PrestartCheckFailedError);
      expect(mockGetPrestartCheck).toHaveBeenCalledWith(
        MOCK_SERVICE_CONFIG_ID_2,
      );
      expect(mockStartService).not.toHaveBeenCalled();
    });
  });

  describe('no service path', () => {
    it('throws when createServiceIfMissing is false', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
          createServiceIfMissing: false,
        }),
      ).rejects.toThrow('Service not found for agent: trader');
    });

    it('throws when createServiceIfMissing is default (false)', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
        }),
      ).rejects.toThrow('Service not found for agent: trader');
    });

    it('throws when stakingProgramId is not provided', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
          createServiceIfMissing: true,
          stakingProgramId: undefined,
        }),
      ).rejects.toThrow('Staking program ID required for trader');
    });

    it('throws when service template is not found for the agent type', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          agentType: 'unknown_agent' as typeof AgentMap.PredictTrader,
          service: null,
          createServiceIfMissing: true,
          stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        }),
      ).rejects.toThrow('Service template not found for unknown_agent');
    });

    it('throws when staking program is not found', async () => {
      const { result } = renderStartService();
      await expect(
        result.current.startService({
          ...baseInput,
          service: null,
          createServiceIfMissing: true,
          stakingProgramId: 'nonexistent-program' as Parameters<
            ReturnType<typeof useStartService>['startService']
          >[0]['stakingProgramId'],
        }),
      ).rejects.toThrow('Staking program not found for trader');
    });

    it('creates service with useMechMarketplace=true for Marketplace mechType', async () => {
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
      });

      expect(mockCreateService).toHaveBeenCalledWith(
        expect.objectContaining({ useMechMarketplace: true }),
      );
    });

    it('creates service with useMechMarketplace=false for Agent mechType', async () => {
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: SECOND_STAKING_PROGRAM_ID,
      });

      expect(mockCreateService).toHaveBeenCalledWith(
        expect.objectContaining({ useMechMarketplace: false }),
      );
    });

    it('skips the staking-program lookup for no_staking (useMechMarketplace=false)', async () => {
      // Connect uses `no_staking`, which has no STAKING_PROGRAMS entry — the
      // lookup must be skipped rather than throwing "Staking program not found".
      const { result } = renderStartService();
      const returned = await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: 'no_staking' as Parameters<
          ReturnType<typeof useStartService>['startService']
        >[0]['stakingProgramId'],
      });

      expect(mockCreateService).toHaveBeenCalledWith(
        expect.objectContaining({
          stakingProgramId: 'no_staking',
          useMechMarketplace: false,
          deploy: false,
        }),
      );
      expect(mockStartService).toHaveBeenCalledWith(MOCK_SERVICE_CONFIG_ID_2);
      expect(returned).toEqual({ service_config_id: MOCK_SERVICE_CONFIG_ID_2 });
    });

    it('starts the created service and returns it', async () => {
      const createdService = { service_config_id: MOCK_SERVICE_CONFIG_ID_2 };
      mockCreateService.mockResolvedValue(createdService);

      const { result } = renderStartService();
      const returned = await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
      });

      expect(mockStartService).toHaveBeenCalledWith(MOCK_SERVICE_CONFIG_ID_2);
      expect(returned).toBe(createdService);
    });

    it('passes correct fields to createService', async () => {
      const { result } = renderStartService();
      await result.current.startService({
        ...baseInput,
        service: null,
        createServiceIfMissing: true,
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
      });

      expect(mockCreateService).toHaveBeenCalledWith({
        stakingProgramId: DEFAULT_STAKING_PROGRAM_ID,
        serviceTemplate: {
          agentType: AgentMap.PredictTrader,
          hash: TRADER_SERVICE_HASH,
          name: TRADER_SERVICE_NAME,
        },
        deploy: false,
        useMechMarketplace: true,
      });
    });
  });
});
