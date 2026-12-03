/**
 * Tests for OLAS contract configuration.
 *
 * `OLAS_CONTRACTS` maps each chain to its ServiceRegistryL2 and
 * ServiceRegistryTokenUtility contracts. These are used for multicall
 * queries to check staking state, bond balances, and service NFT ownership.
 * Wrong contract addresses silently return empty results, making staking
 * appear broken.
 */

import { OLAS_CONTRACTS } from '../../config/olasContracts';
import { EvmChainIdMap, isAgentEvmChainId } from '../../constants/chains';
import { CONTRACT_TYPE } from '../../constants/contract';
import {
  SERVICE_REGISTRY_ADDRESSES,
  SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES,
} from '../../constants/serviceRegistry';

jest.mock(
  'ethers-multicall',
  () =>
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../mocks/ethersMulticall').ethersMulticallMock,
);

describe('OLAS_CONTRACTS', () => {
  it('has no entry for a funding-only chain', () => {
    expect(Object.keys(OLAS_CONTRACTS)).not.toContain(
      String(EvmChainIdMap.Ethereum),
    );
  });

  it("keeps Ethereum's registry addresses in the tables computeAgentId reads", () => {
    expect(SERVICE_REGISTRY_ADDRESSES[EvmChainIdMap.Ethereum]).toBe(
      '0x48b6af7B12C71f09e2fC8aF4855De4Ff54e775cA',
    );
    expect(
      SERVICE_REGISTRY_TOKEN_UTILITY_ADDRESSES[EvmChainIdMap.Ethereum],
    ).toBe('0x3Fb926116D454b95c669B6Bf2E7c3bad8d19affA');
  });

  it('has entries for every agent chain', () => {
    for (const chainId of Object.values(EvmChainIdMap).filter(
      isAgentEvmChainId,
    )) {
      expect(OLAS_CONTRACTS[chainId]).toBeDefined();
    }
  });

  it('covers exactly the 8 agent chains', () => {
    expect(Object.keys(OLAS_CONTRACTS)).toHaveLength(8);
  });

  it('every chain has a ServiceRegistryL2 contract', () => {
    for (const chainId of Object.values(EvmChainIdMap).filter(
      isAgentEvmChainId,
    )) {
      expect(
        OLAS_CONTRACTS[chainId][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
    }
  });

  it('every chain has a ServiceRegistryTokenUtility contract', () => {
    for (const chainId of Object.values(EvmChainIdMap).filter(
      isAgentEvmChainId,
    )) {
      expect(
        OLAS_CONTRACTS[chainId][CONTRACT_TYPE.ServiceRegistryTokenUtility],
      ).toBeDefined();
    }
  });

  it.each([
    [
      EvmChainIdMap.Gnosis,
      '0x9338b5153AE39BB89f50468E608eD9d764B755fD',
      '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
    ],
    [
      EvmChainIdMap.Base,
      '0x3C1fF68f5aa342D296d4DEe4Bb1cACCA912D95fE',
      '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
    ],
    [
      EvmChainIdMap.Mode,
      '0x3C1fF68f5aa342D296d4DEe4Bb1cACCA912D95fE',
      '0x34C895f302D0b5cf52ec0Edd3945321EB0f83dd5',
    ],
    [
      EvmChainIdMap.Optimism,
      '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
      '0xBb7e1D6Cb6F243D6bdE81CE92a9f2aFF7Fbe7eac',
    ],
    [
      EvmChainIdMap.Polygon,
      '0xE3607b00E75f6405248323A9417ff6b39B244b50',
      '0xa45E64d13A30a51b91ae0eb182e88a40e9b18eD8',
    ],
    [
      EvmChainIdMap.Robinhood,
      '0xE3607b00E75f6405248323A9417ff6b39B244b50',
      '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    ],
    [
      EvmChainIdMap.Arbitrum,
      '0xE3607b00E75f6405248323A9417ff6b39B244b50',
      '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    ],
    [
      EvmChainIdMap.Celo,
      '0xE3607b00E75f6405248323A9417ff6b39B244b50',
      '0x3d77596beb0f130a4415df3D2D8232B3d3D31e44',
    ],
  ])(
    'chain %s uses its open-autonomy registry addresses',
    (chainId, registry, utility) => {
      const contracts = OLAS_CONTRACTS[chainId];
      expect(contracts[CONTRACT_TYPE.ServiceRegistryL2].address).toBe(registry);
      expect(contracts[CONTRACT_TYPE.ServiceRegistryTokenUtility].address).toBe(
        utility,
      );
    },
  );

  describe('contract instances are created for each chain', () => {
    it('Gnosis contracts are defined', () => {
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Gnosis][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Gnosis][
          CONTRACT_TYPE.ServiceRegistryTokenUtility
        ],
      ).toBeDefined();
    });

    it('Base contracts are defined', () => {
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Base][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Base][
          CONTRACT_TYPE.ServiceRegistryTokenUtility
        ],
      ).toBeDefined();
    });

    it('Mode contracts are defined', () => {
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Mode][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Mode][
          CONTRACT_TYPE.ServiceRegistryTokenUtility
        ],
      ).toBeDefined();
    });

    it('Optimism contracts are defined', () => {
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Optimism][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Optimism][
          CONTRACT_TYPE.ServiceRegistryTokenUtility
        ],
      ).toBeDefined();
    });

    it('Polygon contracts are defined', () => {
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Polygon][CONTRACT_TYPE.ServiceRegistryL2],
      ).toBeDefined();
      expect(
        OLAS_CONTRACTS[EvmChainIdMap.Polygon][
          CONTRACT_TYPE.ServiceRegistryTokenUtility
        ],
      ).toBeDefined();
    });
  });

  it('the MockMulticallContract constructor was called with the correct address for Gnosis ServiceRegistryL2', () => {
    // The mock records all `new Contract(address, abi)` calls.
    // We verify the Gnosis ServiceRegistry address is correct.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { mockMulticallContract } = require('../mocks/ethersMulticall');
    const allAddresses: string[] = mockMulticallContract.mock.calls.map(
      (call: [string, unknown]) => call[0],
    );
    expect(allAddresses).toContain(
      '0x9338b5153AE39BB89f50468E608eD9d764B755fD',
    );
  });

  it('the MockMulticallContract constructor was called with the correct address for Polygon ServiceRegistryL2', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { mockMulticallContract } = require('../mocks/ethersMulticall');
    const allAddresses: string[] = mockMulticallContract.mock.calls.map(
      (call: [string, unknown]) => call[0],
    );
    expect(allAddresses).toContain(
      '0xE3607b00E75f6405248323A9417ff6b39B244b50',
    );
  });
});
