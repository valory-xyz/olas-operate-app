// Responses from the live transactions-v2-optimism proxy (subgraph v0.0.9),
// captured 2026-12-02 with the shipped 'v2' query documents for an Optimus
// Pearl Safe. Funding-event legs sit in the flat `agentFundingLegs` list the
// query now asks for; the live proxy returns the same legs as the old nested
// `transfers`. Shape, categories, sources, tokens and amounts are verbatim;
// wallet addresses, tx hashes and the service id are replaced with synthetic
// values, and timestamps shifted. _meta is supplied at test time.
export const V2_MASTER_SAFE = '0x000000000000000000000000000000000000a001';
export const V2_AGENT_SAFE = '0x000000000000000000000000000000000000a005';

export const V2_MASTER_RESPONSE = {
  masterSafe: {
    id: '0x000000000000000000000000000000000000a001',
    masterEoa: '0x000000000000000000000000000000000000a002',
    owners: [
      '0x000000000000000000000000000000000000a002',
      '0x000000000000000000000000000000000000a003',
    ],
    threshold: '1',
    historyFloorBlock: '1',
    historyFloorTimestamp: '1772668059',
  },
  fundsMovements: [
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000000000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '316958339015155',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed000049000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: null,
      amount: '41660984845',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000200000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '200000000000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1772668107',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0002',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed00037d000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
      amount: '16000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1772668101',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0003',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
  ],
  bondMovements: [
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed000174000000',
      category: 'SERVICE_BOND_DEPOSIT',
      source: 'SEMANTIC',
      bondType: 'AGENT_BOND',
      token: '0xfc2e6e6bcbd49ccf3a5f029c79984372dcbfe527',
      amount: '50000000000000000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a006',
      blockTimestamp: '1772668087',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0001',
      agentSafe: null,
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed000524000000',
      category: 'SERVICE_BOND_DEPOSIT',
      source: 'SEMANTIC',
      bondType: 'SECURITY_DEPOSIT',
      token: '0xfc2e6e6bcbd49ccf3a5f029c79984372dcbfe527',
      amount: '50000000000000000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a006',
      blockTimestamp: '1772668073',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0005',
      agentSafe: null,
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
  ],
  agentFundingEvents: [
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed0000000000000000000000000000000000000000a001002a',
      txHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      blockTimestamp: '1791679587',
      totalNativeAmount: '317000000000000',
      totalOlasAmount: '0',
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed0002000000000000000000000000000000000000a001002a',
      txHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0002',
      blockTimestamp: '1772668107',
      totalNativeAmount: '200000000000000',
      totalOlasAmount: '0',
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed0003000000000000000000000000000000000000a001002a',
      txHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0003',
      blockTimestamp: '1772668101',
      totalNativeAmount: '0',
      totalOlasAmount: '0',
    },
  ],
  agentFundingLegs: [
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed000049000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: null,
      amount: '41660984845',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
      agentFundingEvent: {
        id: '0x00000000000000000000000000000000000000000000000000000000feed0000000000000000000000000000000000000000a001002a',
      },
    },
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000000000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '316958339015155',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
      agentFundingEvent: {
        id: '0x00000000000000000000000000000000000000000000000000000000feed0000000000000000000000000000000000000000a001002a',
      },
    },
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000200000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '200000000000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1772668107',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0002',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
      agentFundingEvent: {
        id: '0x00000000000000000000000000000000000000000000000000000000feed0002000000000000000000000000000000000000a001002a',
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed00037d000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
      amount: '16000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1772668101',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0003',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
      agentFundingEvent: {
        id: '0x00000000000000000000000000000000000000000000000000000000feed0003000000000000000000000000000000000000a001002a',
      },
    },
  ],
};

export const V2_AGENT_RESPONSE = {
  fundsMovements: [
    {
      id: '0x746f7075703a00000000000000000000000000000000000000000000000000000000feed0004',
      category: 'AGENT_SAFE_TO_AGENT_EOA',
      source: 'SEMANTIC',
      token: null,
      amount: '41660984845',
      from: '0x000000000000000000000000000000000000a005',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1792620947',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0004',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000000000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '316958339015155',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed000049000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: null,
      amount: '41660984845',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1791679587',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0000',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x7369676e65723a00000000000000000000000000000000000000000000000000000000feed000200000000',
      category: 'MASTER_TO_AGENT',
      source: 'SEMANTIC',
      token: null,
      amount: '200000000000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a004',
      blockTimestamp: '1772668107',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0002',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
    {
      id: '0x00000000000000000000000000000000000000000000000000000000feed00037d000000',
      category: 'MASTER_TO_AGENT',
      source: 'RAW_TRANSFER',
      token: '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
      amount: '16000000',
      from: '0x000000000000000000000000000000000000a001',
      to: '0x000000000000000000000000000000000000a005',
      blockTimestamp: '1772668101',
      transactionHash:
        '0x00000000000000000000000000000000000000000000000000000000feed0003',
      agentSafe: {
        id: '0x000000000000000000000000000000000000a005',
        service: {
          id: '0x2a',
          serviceId: '42',
          agentIds: [40],
        },
      },
      service: {
        id: '0x2a',
        serviceId: '42',
        agentIds: [40],
      },
    },
  ],
};
