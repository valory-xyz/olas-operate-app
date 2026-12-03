import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { AgentTransactionHistory } from '../../../../components/AgentWallet/BalancesAndAssets/AgentTransactionHistory';
import { TransactionHistory } from '../../../../components/PearlWallet/History/TransactionHistory';
import { AGENT_CONFIG } from '../../../../config/agents';
import { AgentMap } from '../../../../constants/agent';
import { EvmChainIdMap } from '../../../../constants/chains';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../helpers/queryClient';
import {
  V2_AGENT_RESPONSE,
  V2_AGENT_SAFE,
  V2_MASTER_RESPONSE,
  V2_MASTER_SAFE,
} from './v2ReplayFixture';

// Replays captured v2 responses through the unmocked service, Zod schema,
// normalizer, hook and view. Only the network and providers are stubbed.

const mockGraphqlRequest = jest.fn();
jest.mock('graphql-request', () => ({
  request: (...args: unknown[]) => mockGraphqlRequest(...args),
  gql: (strings: TemplateStringsArray, ...values: unknown[]) =>
    String.raw({ raw: strings }, ...values),
}));

const mockUsePearlWallet = jest.fn();
jest.mock('../../../../context/PearlWalletProvider', () => ({
  usePearlWallet: () => mockUsePearlWallet(),
}));

const mockUseServices = jest.fn();
jest.mock('../../../../hooks/useServices', () => ({
  useServices: () => mockUseServices(),
}));

const mockUseService = jest.fn();
jest.mock('../../../../hooks/useService', () => ({
  useService: () => mockUseService(),
}));

jest.mock(
  '../../../../components/PearlWallet/History/TransactionRowIcon',
  () => ({
    TransactionRowIcon: () => <span data-testid="row-icon" />,
  }),
);

const freshMeta = () => ({
  block: {
    number: 160313134,
    timestamp: Math.floor(Date.now() / 1000) - 60,
  },
  hasIndexingErrors: false,
});

describe('Optimism transaction history — v0.0.9 response replay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseServices.mockReturnValue({
      services: undefined,
      getAgentTypeFromService: () => null,
      selectedAgentConfig: AGENT_CONFIG[AgentMap.Optimus],
      selectedService: { service_config_id: 'sc-optimus' },
    });
  });

  it('Pearl Wallet shows one summed "Fund Optimus" row per funding tx', async () => {
    mockUsePearlWallet.mockReturnValue({
      walletChainId: EvmChainIdMap.Optimism,
      masterSafeAddress: V2_MASTER_SAFE,
    });
    mockGraphqlRequest.mockResolvedValueOnce({
      ...V2_MASTER_RESPONSE,
      _meta: freshMeta(),
    });

    const { container } = render(<TransactionHistory />, {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(mockGraphqlRequest).toHaveBeenCalledTimes(1));
    expect(mockGraphqlRequest.mock.calls[0][1]).toContain(
      'GetTransactionHistoryV2',
    );

    expect(await screen.findAllByText('Fund Optimus')).toHaveLength(3);
    const text = container.textContent ?? '';
    // Safe leg 0.0000000417 + Signer leg 0.000316958 ETH, one line.
    expect(text).toContain('-0.00032');
    expect(text).not.toContain('<0.00001');
    expect(text).toContain('-0.0002');
    expect(text).toContain('-16.00');
    expect(text).toContain('USDC');
  });

  it('Agent Wallet splits the funding by side and shows the automatic top-up', async () => {
    mockUseService.mockReturnValue({
      getServiceSafeOf: () => ({ address: V2_AGENT_SAFE }),
    });
    mockGraphqlRequest.mockResolvedValueOnce({
      ...V2_AGENT_RESPONSE,
      _meta: freshMeta(),
    });

    const { container } = render(<AgentTransactionHistory />, {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(mockGraphqlRequest).toHaveBeenCalledTimes(1));
    const [, query] = mockGraphqlRequest.mock.calls[0];
    expect(query).toContain('GetAgentTransactionHistoryV2');
    expect(query).toContain('AGENT_SAFE_TO_AGENT_EOA');

    // Safe leg of the split and the USDC funding.
    expect(await screen.findAllByText('Fund agent')).toHaveLength(2);
    // Signer leg of the split, the Signer-only funding, and the top-up.
    expect(screen.getAllByText('Allocated for execution costs')).toHaveLength(
      3,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('+<0.00001');
    expect(text).toContain('+0.00032');
    expect(text).toContain('+0.0002');
    expect(text).toContain('+16.00');
    // The top-up is internal, so unsigned.
    expect(screen.getByText('<0.00001')).toBeInTheDocument();
  });

  it('shows the spinner, not the empty state, while refetching after a failed fetch', async () => {
    mockUsePearlWallet.mockReturnValue({
      walletChainId: EvmChainIdMap.Gnosis,
      masterSafeAddress: V2_MASTER_SAFE,
    });
    mockGraphqlRequest.mockRejectedValueOnce(new Error('504 Gateway Timeout'));
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <TransactionHistory />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('Error loading transaction history.'),
    ).toBeInTheDocument();

    mockGraphqlRequest.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      void queryClient.refetchQueries();
    });

    await waitFor(() =>
      expect(container.querySelector('.ant-spin')).toBeTruthy(),
    );
    expect(
      screen.queryByText('There are no transaction records yet.'),
    ).not.toBeInTheDocument();
  });

  it('Agent Wallet shows the spinner, not the empty state, while refetching after a failed fetch', async () => {
    mockUseService.mockReturnValue({
      getServiceSafeOf: () => ({ address: V2_AGENT_SAFE }),
    });
    mockGraphqlRequest.mockRejectedValueOnce(new Error('504 Gateway Timeout'));
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AgentTransactionHistory />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('Error loading transaction history.'),
    ).toBeInTheDocument();

    mockGraphqlRequest.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      void queryClient.refetchQueries();
    });

    await waitFor(() =>
      expect(container.querySelector('.ant-spin')).toBeTruthy(),
    );
    expect(
      screen.queryByText('There are no transaction records yet.'),
    ).not.toBeInTheDocument();
  });
});
