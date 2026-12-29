import { TransactionHistorySchemaRevision } from '@/types/TransactionHistory';

import {
  EvmChainId,
  EvmChainIdMap,
  MiddlewareChainMap,
  SupportedMiddlewareChain,
} from './chains';

type Url = `http${'s' | ''}://${string}`;

export const BACKEND_URL: Url = `https://localhost:${process.env.NODE_ENV === 'production' ? 8765 : 8000}/api`;
export const BACKEND_URL_V2: Url = `https://localhost:${process.env.NODE_ENV === 'production' ? 8765 : 8000}/api/v2`;

// The local agent server exposed by the running agent (shared across agents).
// Hosts the agent UI (`/`, embedded in Profile), the healthcheck / funds-status endpoints
export const AGENT_SERVER_URL: Url = 'http://127.0.0.1:8716';

// Connect: where to send users when no Claude harness is installed. The Claude
// Code CLI is Connect's default harness, so the install instructions for *it*
// are what an operator with nothing installed needs.
export const CLAUDE_CODE_CLI_INSTALL_URL: Url =
  'https://code.claude.com/docs/en/quickstart#step-1-install-claude-code';

// pearl site
export const PEARL_URL: Url = 'https://www.pearl.you';
export const FAQ_URL: Url = `${PEARL_URL}#FAQ`;
export const DOWNLOAD_URL: Url = `${PEARL_URL}#update`;
// to be moved to pearl site
export const TERMS_AND_CONDITIONS_URL: Url = 'https://olas.network/pearl-terms';
// Pearl Terms section covering the risks specific to Pearl Connect
export const PEARL_CONNECT_RISKS_TERMS_URL: Url = `${TERMS_AND_CONDITIONS_URL}#section-6-1-2`;

// Post about the Legacy tab; while undefined, the welcome window hides its link
export const LEGACY_TAB_BLOG_URL: Url | undefined = undefined;

// Staking history
// Absent for chains with no staking subgraph (Robinhood): `useRewardsHistory`
// does not query there. Base and Polygon use SQD squids, served path-style under
// the shared host; the rest are graph-node subgraph proxies (host-style).
// Rollback: restore the chain's https://staking-{chain}.subgraph.autonolas.tech
// URL and remove its REWARDS_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN entry.
export const REWARDS_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN: Partial<
  Record<EvmChainId, Url>
> = {
  [EvmChainIdMap.Gnosis]: 'https://staking-gnosis.subgraph.autonolas.tech',
  [EvmChainIdMap.Base]:
    'https://subgraph.autonolas.tech/squid/staking-base/graphql',
  [EvmChainIdMap.Mode]: 'https://staking-mode.subgraph.autonolas.tech',
  [EvmChainIdMap.Optimism]: 'https://staking-optimism.subgraph.autonolas.tech',
  [EvmChainIdMap.Polygon]:
    'https://subgraph.autonolas.tech/squid/staking-polygon/graphql',
};

export type RewardsHistorySchemaRevision = 'graph' | 'sqd';

// Which query dialect each chain's staking indexer speaks: graph-node, or
// OpenReader on SQD squids. When a chain's backend changes, flip its entry
// here; absent entries default to graph.
export const REWARDS_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN: Partial<
  Record<EvmChainId, RewardsHistorySchemaRevision>
> = {
  [EvmChainIdMap.Base]: 'sqd',
  [EvmChainIdMap.Polygon]: 'sqd',
};

export const getRewardsHistorySchemaRevision = (
  chainId: EvmChainId,
): RewardsHistorySchemaRevision =>
  REWARDS_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN[chainId] ?? 'graph';

// pearl-transactions endpoints, one entry per shipped network (Mode is
// deprecated). An undefined/absent entry surfaces the "not available on this
// network yet" state instead of fetching. Gnosis/Optimism are graph-node
// subgraph proxies (host-style); Polygon, Base and Robinhood are SQD squids,
// which are served path-style under the shared host — the two URL shapes are
// deliberate.
// Gnosis/Optimism rollback: 'https://transactions-{gnosis,optimism}.subgraph.autonolas.tech/' + 'v1'.
// Base rollback: 'https://transactions-base.subgraph.autonolas.tech/' + 'v2'.
export const TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN: Partial<
  Record<EvmChainId, Url>
> = {
  [EvmChainIdMap.Gnosis]:
    'https://transactions-v2-gnosis.subgraph.autonolas.tech/',
  [EvmChainIdMap.Polygon]:
    'https://subgraph.autonolas.tech/squid/transactions-polygon/graphql',
  [EvmChainIdMap.Optimism]:
    'https://transactions-v2-optimism.subgraph.autonolas.tech/',
  [EvmChainIdMap.Base]:
    'https://subgraph.autonolas.tech/squid/transactions-base/graphql',
  [EvmChainIdMap.Robinhood]:
    'https://subgraph.autonolas.tech/squid/transactions-robinhood/graphql',
};

// Which pearl-transactions schema each chain's deployment serves (see
// TransactionHistorySchemaRevision). When a chain's backend changes, flip its
// entry here; absent entries default to v1.
export const TRANSACTION_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN: Partial<
  Record<EvmChainId, TransactionHistorySchemaRevision>
> = {
  [EvmChainIdMap.Gnosis]: 'v2',
  [EvmChainIdMap.Optimism]: 'v2',
  [EvmChainIdMap.Base]: 'sqd',
  [EvmChainIdMap.Polygon]: 'sqd',
  [EvmChainIdMap.Robinhood]: 'sqd',
};

export const getTransactionHistorySchemaRevision = (
  chainId: EvmChainId,
): TransactionHistorySchemaRevision =>
  TRANSACTION_HISTORY_SUBGRAPH_SCHEMA_BY_EVM_CHAIN[chainId] ?? 'v1';

// telegram
export const SUPPORT_URL: Url = 'https://t.me/olaschat';

// github
export const GITHUB_API_LATEST_RELEASE: Url =
  'https://api.github.com/repos/valory-xyz/olas-operate-app/releases/latest';
export const GITHUB_API_RELEASES: Url =
  'https://github.com/valory-xyz/olas-operate-app/releases';

// ipfs
export const IPFS_GATEWAY_URL: Url = 'https://gateway.autonolas.tech/ipfs/';

// others
export const COINGECKO_URL: string = 'https://www.coingecko.com';
export const COINGECKO_DEMO_API_URL: string =
  'https://support.coingecko.com/hc/en-us/articles/21880397454233-User-Guide-How-to-sign-up-for-CoinGecko-Demo-API-and-generate-an-API-key';
export const GEMINI_API_URL: string = 'https://aistudio.google.com/app/apikey';
export const OPEN_AI_API_URL: string =
  'https://help.openai.com/en/articles/4936850-where-do-i-find-my-openai-api-key';
export const X_ACCOUNT_API_TOKENS_GUIDE_URL: Url =
  'https://github.com/dvilelaf/meme-ooorr/blob/main/docs/twitter_dev_account.md';
export const X_DEVELOPER_CONSOLE_URL: Url = 'https://console.x.ai/';

export const WEB3AUTH_URL: Url = 'https://web3auth.io';
export const WEB3AUTH_TERMS_AND_CONDITIONS_URL: Url = `${WEB3AUTH_URL}/docs/legal/terms-and-conditions`;
export const SAFE_URL: Url = 'https://safe.global/';
export const PEARL_LICENSE: Url =
  'https://github.com/valory-xyz/olas-operate-app/blob/main/LICENSE';

// explorers @note DO NOT END WITH `/`
const GNOSIS_EXPLORER_URL: Url = 'https://gnosis.blockscout.com';
const BASE_EXPLORER_URL: Url = 'https://basescan.org';
const MODE_EXPLORER_URL: Url = 'https://explorer.mode.network';
const OPTIMISM_EXPLORER_URL: Url = 'https://optimistic.etherscan.io';
const POLYGON_EXPLORER_URL: Url = 'https://polygonscan.com';
// Blockscout is the only explorer on Robinhood Chain.
const ROBINHOOD_EXPLORER_URL: Url = 'https://robinhoodchain.blockscout.com';
const ETHEREUM_EXPLORER_URL: Url = 'https://etherscan.io';
const ARBITRUM_EXPLORER_URL: Url = 'https://arbiscan.io';
const CELO_EXPLORER_URL: Url = 'https://celoscan.io';

export const EXPLORER_URL_BY_MIDDLEWARE_CHAIN: Record<
  SupportedMiddlewareChain,
  Url
> = {
  [MiddlewareChainMap.GNOSIS]: GNOSIS_EXPLORER_URL,
  [MiddlewareChainMap.BASE]: BASE_EXPLORER_URL,
  [MiddlewareChainMap.MODE]: MODE_EXPLORER_URL,
  [MiddlewareChainMap.OPTIMISM]: OPTIMISM_EXPLORER_URL,
  [MiddlewareChainMap.POLYGON]: POLYGON_EXPLORER_URL,
  [MiddlewareChainMap.ROBINHOOD]: ROBINHOOD_EXPLORER_URL,
  [MiddlewareChainMap.ETHEREUM]: ETHEREUM_EXPLORER_URL,
  [MiddlewareChainMap.ARBITRUM_ONE]: ARBITRUM_EXPLORER_URL,
  [MiddlewareChainMap.CELO]: CELO_EXPLORER_URL,
};

export const BLOCKSCOUT_URL_BY_MIDDLEWARE_CHAIN: Record<
  SupportedMiddlewareChain,
  Url
> = {
  [MiddlewareChainMap.GNOSIS]: GNOSIS_EXPLORER_URL,
  [MiddlewareChainMap.BASE]: 'https://base.blockscout.com',
  [MiddlewareChainMap.MODE]: 'https://explorer.mode.network',
  [MiddlewareChainMap.OPTIMISM]: 'https://optimism.blockscout.com',
  [MiddlewareChainMap.POLYGON]: 'https://polygon.blockscout.com',
  [MiddlewareChainMap.ROBINHOOD]: ROBINHOOD_EXPLORER_URL,
  [MiddlewareChainMap.ETHEREUM]: 'https://eth.blockscout.com',
  [MiddlewareChainMap.ARBITRUM_ONE]: 'https://arbitrum.blockscout.com',
  [MiddlewareChainMap.CELO]: 'https://celo.blockscout.com',
};

// on-ramp
export const ON_RAMP_GATEWAY_URL = `https://proxy.transak.${process.env.NODE_ENV === 'production' ? '' : 'staging.'}autonolas.tech/`;

// pearl-api url
export const PEARL_API_URL = 'https://pearl-api.olas.network';

// web3auth
export const WEB3AUTH_GATEWAY_URL = `${PEARL_API_URL}/web3auth`;
export const WEB3AUTH_LOGIN_URL = `${WEB3AUTH_GATEWAY_URL}/login`;
export const WEB3AUTH_SWAP_OWNER_URL = `${WEB3AUTH_GATEWAY_URL}/swap-owner-session`;
export const WEB3AUTH_STATUS_URL = `${PEARL_API_URL}/api/web3auth/status`;

// support API
export const SUPPORT_API_URL = `${PEARL_API_URL}/api/zendesk`;

// onboarding survey (OPE-1899) — one anonymous row per submission
export const ONBOARDING_SURVEY_API_URL = `${PEARL_API_URL}/api/feedback/onboarding-survey`;

// funding flow "Other chain / Other token" requests
export const FUNDING_REQUEST_API_URL = `${PEARL_API_URL}/api/feedback/funding-request`;

// geo eligibility
export const GEO_ELIGIBILITY_API_URL = `${PEARL_API_URL}/api/geo/agent-eligibility`;
export const GEO_ELIGIBILITY_DOCS_URL =
  'https://docs.polymarket.com/polymarket-learn/FAQ/geoblocking#close-only-countries';
export const POLYMARKET_DEPOSIT_WALLET_MIGRATION_URL: Url =
  'https://docs.polymarket.com/trading/deposit-wallet-migration';

// Predict website
export const PREDICT_WEBSITE_URL = 'https://predict.olas.network';

// Govern app
export const GOVERN_APP_URL = 'https://govern.olas.network';
