/**
 * Tests for URL constants.
 *
 * Several URLs are environment-dependent: BACKEND_URL and BACKEND_URL_V2 use
 * port 8765 in production and 8000 in development. ON_RAMP_GATEWAY_URL uses
 * a staging subdomain in non-production environments. Getting these wrong
 * causes backend connectivity failures or on-ramp routing to the wrong
 * environment.
 *
 * Static URLs are validated to ensure they start with https:// and follow
 * the expected structure (correct host, path format).
 */

import {
  EvmChainIdMap,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
  SupportedMiddlewareChainMap,
} from '../../constants/chains';

// We need the multicall mock because urls.ts imports from ./chains which
// transitively loads constants/providers.ts.
jest.mock(
  'ethers-multicall',
  () =>
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../mocks/ethersMulticall').ethersMulticallMock,
);

// ─── Environment-dependent URLs ───────────────────────────────────────────────

describe('BACKEND_URL — environment-dependent port', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    Object.assign(process.env, { NODE_ENV: originalNodeEnv });
    jest.resetModules();
  });

  it('uses port 8000 in development', () => {
    Object.assign(process.env, { NODE_ENV: 'development' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BACKEND_URL } = require('../../constants/urls');
    expect(BACKEND_URL).toBe('https://localhost:8000/api');
  });

  it('uses port 8765 in production', () => {
    Object.assign(process.env, { NODE_ENV: 'production' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BACKEND_URL } = require('../../constants/urls');
    expect(BACKEND_URL).toBe('https://localhost:8765/api');
  });
});

describe('BACKEND_URL_V2 — environment-dependent port', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    Object.assign(process.env, { NODE_ENV: originalNodeEnv });
    jest.resetModules();
  });

  it('uses port 8000 in development', () => {
    Object.assign(process.env, { NODE_ENV: 'development' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BACKEND_URL_V2 } = require('../../constants/urls');
    expect(BACKEND_URL_V2).toBe('https://localhost:8000/api/v2');
  });

  it('uses port 8765 in production', () => {
    Object.assign(process.env, { NODE_ENV: 'production' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BACKEND_URL_V2 } = require('../../constants/urls');
    expect(BACKEND_URL_V2).toBe('https://localhost:8765/api/v2');
  });
});

describe('ON_RAMP_GATEWAY_URL — environment-dependent subdomain', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    Object.assign(process.env, { NODE_ENV: originalNodeEnv });
    jest.resetModules();
  });

  it('uses the production domain (no staging subdomain) in production', () => {
    Object.assign(process.env, { NODE_ENV: 'production' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ON_RAMP_GATEWAY_URL } = require('../../constants/urls');
    // Production: staging subdomain is empty string → no staging
    expect(ON_RAMP_GATEWAY_URL).toBe('https://proxy.transak.autonolas.tech/');
    expect(ON_RAMP_GATEWAY_URL).not.toContain('staging');
  });

  it('uses the staging domain in development', () => {
    Object.assign(process.env, { NODE_ENV: 'development' });
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ON_RAMP_GATEWAY_URL } = require('../../constants/urls');
    expect(ON_RAMP_GATEWAY_URL).toBe(
      'https://proxy.transak.staging.autonolas.tech/',
    );
    expect(ON_RAMP_GATEWAY_URL).toContain('staging');
  });
});

// ─── Static URLs ─────────────────────────────────────────────────────────────

describe('static URL constants', () => {
  // Import after any env resets to get a stable snapshot
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it('PEARL_URL points to pearl.you', () => {
    expect(urls.PEARL_URL).toBe('https://www.pearl.you');
  });

  it('FAQ_URL is anchored from PEARL_URL', () => {
    expect(urls.FAQ_URL).toBe('https://www.pearl.you#FAQ');
  });

  it('DOWNLOAD_URL is anchored from PEARL_URL', () => {
    expect(urls.DOWNLOAD_URL).toBe('https://www.pearl.you#update');
  });

  it('TERMS_AND_CONDITIONS_URL points to olas.network', () => {
    expect(urls.TERMS_AND_CONDITIONS_URL).toContain('olas.network');
  });

  it('PEARL_API_URL is the correct production API host', () => {
    expect(urls.PEARL_API_URL).toBe('https://pearl-api.olas.network');
  });

  it('SUPPORT_API_URL is derived from PEARL_API_URL', () => {
    expect(urls.SUPPORT_API_URL).toBe(
      'https://pearl-api.olas.network/api/zendesk',
    );
  });

  it('FUNDING_REQUEST_API_URL is derived from PEARL_API_URL', () => {
    expect(urls.FUNDING_REQUEST_API_URL).toBe(
      'https://pearl-api.olas.network/api/feedback/funding-request',
    );
  });

  it('GEO_ELIGIBILITY_API_URL is derived from PEARL_API_URL', () => {
    expect(urls.GEO_ELIGIBILITY_API_URL).toBe(
      'https://pearl-api.olas.network/api/geo/agent-eligibility',
    );
  });

  it('GITHUB_API_LATEST_RELEASE points to the correct repo', () => {
    expect(urls.GITHUB_API_LATEST_RELEASE).toBe(
      'https://api.github.com/repos/valory-xyz/olas-operate-app/releases/latest',
    );
  });

  it('WEB3AUTH_LOGIN_URL is derived from WEB3AUTH_GATEWAY_URL', () => {
    expect(urls.WEB3AUTH_LOGIN_URL).toBe(
      'https://pearl-api.olas.network/web3auth/login',
    );
  });

  it('WEB3AUTH_SWAP_OWNER_URL is derived from WEB3AUTH_GATEWAY_URL', () => {
    expect(urls.WEB3AUTH_SWAP_OWNER_URL).toBe(
      'https://pearl-api.olas.network/web3auth/swap-owner-session',
    );
  });

  it('WEB3AUTH_STATUS_URL points to the pearl-api status route', () => {
    expect(urls.WEB3AUTH_STATUS_URL).toBe(
      'https://pearl-api.olas.network/api/web3auth/status',
    );
  });

  it('PREDICT_WEBSITE_URL points to predict.olas.network', () => {
    expect(urls.PREDICT_WEBSITE_URL).toBe('https://predict.olas.network');
  });

  it('GOVERN_APP_URL points to govern.olas.network', () => {
    expect(urls.GOVERN_APP_URL).toBe('https://govern.olas.network');
  });

  // Pinned as a literal on purpose. The only other assertion on this constant
  // (ConnectSessionAlert.test.tsx) compares the rendered href against the
  // constant itself, so it passes for whatever value the constant holds. This
  // is the one test that fails if the destination is wrong, or is reverted to
  // the Claude Desktop download page.
  it('CLAUDE_CODE_CLI_INSTALL_URL points at the CLI install step', () => {
    expect(urls.CLAUDE_CODE_CLI_INSTALL_URL).toBe(
      'https://code.claude.com/docs/en/quickstart#step-1-install-claude-code',
    );
  });
});

// ─── Per-chain URL maps ───────────────────────────────────────────────────────

describe('REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it('has an entry for all 5 supported EVM chains', () => {
    for (const chainId of [100, 8453, 34443, 10, 137]) {
      expect(
        urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId as never],
      ).toBeDefined();
    }
  });

  it('covers exactly 5 chains (Robinhood has no staking subgraph)', () => {
    expect(
      Object.keys(urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN),
    ).toHaveLength(5);
    expect(
      urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[EvmChainIdMap.Robinhood],
    ).toBeUndefined();
  });

  it('all subgraph URLs contain "autonolas.tech"', () => {
    for (const url of Object.values(
      urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN,
    )) {
      expect(url).toContain('autonolas.tech');
    }
  });

  it('Gnosis subgraph URL contains "gnosis"', () => {
    expect(urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[100]).toContain(
      'gnosis',
    );
  });

  it('Base subgraph URL contains "base"', () => {
    expect(urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[8453]).toContain(
      'base',
    );
  });

  it.each([
    ['Base', EvmChainIdMap.Base],
    ['Polygon', EvmChainIdMap.Polygon],
  ] as const)('%s points at the staking squid', (name, chainId) => {
    expect(urls.REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId]).toBe(
      `https://subgraph.autonolas.tech/squid/staking-${name.toLowerCase()}/graphql`,
    );
  });
});

describe('getRewardsHistorySchemaRevision', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it.each([
    ['Base', EvmChainIdMap.Base],
    ['Polygon', EvmChainIdMap.Polygon],
  ] as const)('%s is served by a squid', (_name, chainId) => {
    expect(urls.getRewardsHistorySchemaRevision(chainId)).toBe('sqd');
  });

  it('every other chain stays on graph', () => {
    for (const chainId of [
      EvmChainIdMap.Gnosis,
      EvmChainIdMap.Mode,
      EvmChainIdMap.Optimism,
    ]) {
      expect(urls.getRewardsHistorySchemaRevision(chainId)).toBe('graph');
    }
  });
});

describe('EXPLORER_URL_BY_MIDDLEWARE_CHAIN', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it('has an entry for every supported middleware chain', () => {
    for (const chain of Object.values(
      SupportedMiddlewareChainMap,
    ) as SupportedMiddlewareChain[]) {
      expect(urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[chain]).toBeDefined();
    }
  });

  it('no explorer URL ends with a trailing slash (would break address append)', () => {
    for (const url of Object.values(urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN)) {
      expect(url.endsWith('/')).toBe(false);
    }
  });

  it('Gnosis explorer is gnosis.blockscout.com', () => {
    expect(
      urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[MiddlewareChainMap.GNOSIS],
    ).toBe('https://gnosis.blockscout.com');
  });

  it('Base explorer is basescan.org', () => {
    expect(urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[MiddlewareChainMap.BASE]).toBe(
      'https://basescan.org',
    );
  });

  it('Optimism explorer is optimistic.etherscan.io', () => {
    expect(
      urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[MiddlewareChainMap.OPTIMISM],
    ).toBe('https://optimistic.etherscan.io');
  });

  it('Polygon explorer is polygonscan.com', () => {
    expect(
      urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[MiddlewareChainMap.POLYGON],
    ).toBe('https://polygonscan.com');
  });

  it('Mode explorer is explorer.mode.network', () => {
    expect(urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[MiddlewareChainMap.MODE]).toBe(
      'https://explorer.mode.network',
    );
  });
});

describe('URLs for the chains Connect added', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it.each([
    [
      MiddlewareChainMap.ETHEREUM,
      'https://etherscan.io',
      'https://eth.blockscout.com',
    ],
    [
      MiddlewareChainMap.ARBITRUM_ONE,
      'https://arbiscan.io',
      'https://arbitrum.blockscout.com',
    ],
    [
      MiddlewareChainMap.CELO,
      'https://celoscan.io',
      'https://celo.blockscout.com',
    ],
  ])('%s explores on %s and %s', (chain, explorer, blockscout) => {
    expect(urls.EXPLORER_URL_BY_MIDDLEWARE_CHAIN[chain]).toBe(explorer);
    expect(urls.BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN[chain]).toBe(blockscout);
  });
});

describe('BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it('has an entry for every supported middleware chain', () => {
    for (const chain of Object.values(
      SupportedMiddlewareChainMap,
    ) as SupportedMiddlewareChain[]) {
      expect(urls.BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN[chain]).toBeDefined();
    }
  });

  it('covers exactly 9 chains', () => {
    expect(Object.keys(urls.BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN)).toHaveLength(
      9,
    );
  });

  it('all Blockscout URLs contain "blockscout" or "explorer"', () => {
    for (const url of Object.values(urls.BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN)) {
      expect(url.includes('blockscout') || url.includes('explorer')).toBe(true);
    }
  });
});

describe('TRANSACTION_HISTORY_SUBGRAPH_*_BY_EVM_CHAIN — Base', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  // Pinned as literals on purpose: the service tests override Base's URL and
  // revision, so this is the test that fails if Base is pointed away from the
  // transactions-base squid or its revision drifts from sqd.
  it('points Base at the transactions-base squid', () => {
    expect(
      urls.TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[EvmChainIdMap.Base],
    ).toBe('https://subgraph.autonolas.tech/squid/transactions-base/graphql');
  });

  it('reads Base with the sqd schema revision', () => {
    expect(urls.getTransactionHistorySchemaRevision(EvmChainIdMap.Base)).toBe(
      'sqd',
    );
  });
});

describe('TRANSACTION_HISTORY_SUBGRAPH_*_BY_EVM_CHAIN — Gnosis and Optimism', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  // Literals: the old transactions-{gnosis,optimism} proxies still serve v1, so URL and revision must change together.
  it.each([
    [
      EvmChainIdMap.Gnosis,
      'https://transactions-v2-gnosis.subgraph.autonolas.tech/',
    ],
    [
      EvmChainIdMap.Optimism,
      'https://transactions-v2-optimism.subgraph.autonolas.tech/',
    ],
  ])('points chain %i at its v2 proxy and reads it as v2', (chainId, url) => {
    expect(urls.TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId]).toBe(
      url,
    );
    expect(urls.getTransactionHistorySchemaRevision(chainId)).toBe('v2');
  });
});

describe('TRANSACTION_HISTORY_SUBGRAPH_*_BY_EVM_CHAIN — Robinhood', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  it('points Robinhood at the transactions-robinhood squid', () => {
    expect(
      urls.TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[
        EvmChainIdMap.Robinhood
      ],
    ).toBe(
      'https://subgraph.autonolas.tech/squid/transactions-robinhood/graphql',
    );
  });

  it('reads Robinhood with the sqd schema revision', () => {
    expect(
      urls.getTransactionHistorySchemaRevision(EvmChainIdMap.Robinhood),
    ).toBe('sqd');
  });
});

describe('TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN — Mode', () => {
  let urls: typeof import('../../constants/urls');

  beforeAll(async () => {
    urls = await import('../../constants/urls');
  });

  // Mode is deprecated and has no indexer, so it must keep the not-available
  // state while other chains gain endpoints.
  it('leaves Mode without an endpoint', () => {
    expect(
      urls.TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[EvmChainIdMap.Mode],
    ).toBeUndefined();
  });
});
