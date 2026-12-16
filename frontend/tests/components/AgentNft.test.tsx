import { render, screen } from '@testing-library/react';

import { AgentNft } from '../../components/AgentNft';
import { EvmChainIdMap } from '../../constants/chains';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock(
  'ethers-multicall',
  () => require('../mocks/ethersMulticall').ethersMulticallMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock('../../config/providers', () => ({ providers: [] }));

jest.mock('../../hooks', () => ({
  useServices: () => ({
    selectedAgentConfig: { evmHomeChainId: 100 },
    selectedService: { service_config_id: 'sc-1' },
  }),
  useService: () => ({ serviceNftTokenId: 42 }),
}));

describe('AgentNft', () => {
  it("links an Ethereum instance's NFT on Ethereum's explorer and registry", () => {
    render(<AgentNft chainId={EvmChainIdMap.Ethereum} />);

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://eth.blockscout.com/token/0x48b6af7B12C71f09e2fC8aF4855De4Ff54e775cA/instance/42',
    );
  });

  it('centres the row by default and left-aligns it on request (row 217g)', () => {
    const { rerender } = render(<AgentNft />);
    const row = () => screen.getByRole('link').parentElement!;
    expect(row()).toHaveClass('ant-flex-justify-center');

    rerender(<AgentNft justify="flex-start" />);
    expect(row()).toHaveClass('ant-flex-justify-flex-start');
  });
});
