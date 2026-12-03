import { gql, request } from 'graphql-request';

import { EvmChainId } from '@/constants/chains';
import {
  getTransactionHistorySchemaRevision,
  TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN,
} from '@/constants/urls';
import { Address } from '@/types/Address';
import {
  TransactionHistoryResponse,
  TransactionHistoryResponseSchema,
  TransactionHistoryResponseSqdSchema,
  TransactionHistoryResponseV2Schema,
} from '@/types/TransactionHistory';
// Deep import (not the '@/utils' barrel): config/chains pulls the barrel at
// module init, so barrel-importing here forms a cycle that breaks test loads.
import {
  normalizeTransactionHistoryResponseSqd,
  normalizeTransactionHistoryResponseV2,
} from '@/utils/transactionHistory';

const FETCH_TRANSACTION_HISTORY_QUERY = gql`
  query GetTransactionHistory($masterSafe: Bytes!, $first: Int!, $skip: Int!) {
    masterSafe(id: $masterSafe) {
      id
      masterEoa
      owners
      threshold
      historyFloorBlock
      historyFloorTimestamp
    }
    fundsMovements(
      where: {
        masterSafe: $masterSafe
        category_in: [
          SERVICE_BOND_DEPOSIT
          SERVICE_BOND_REFUND
          MASTER_FUNDING_IN
          AGENT_TO_MASTER
          MASTER_TO_AGENT
          MASTER_WITHDRAWAL
        ]
      }
      orderBy: blockTimestamp
      orderDirection: desc
      first: $first
      skip: $skip
    ) {
      id
      category
      source
      bondType
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          agentIds
        }
      }
      service {
        id
        agentIds
      }
    }
    agentFundingEvents(
      where: { masterSafe: $masterSafe }
      orderBy: blockTimestamp
      orderDirection: desc
      first: $first
      skip: $skip
    ) {
      id
      txHash
      blockTimestamp
      totalNativeAmount
      totalOlasAmount
      transfers {
        id
        category
        source
        bondType
        token
        amount
        from
        to
        blockTimestamp
        transactionHash
        agentSafe {
          id
          service {
            id
            agentIds
          }
        }
        service {
          id
          agentIds
        }
      }
    }
    _meta {
      block {
        number
        timestamp
      }
      hasIndexingErrors
    }
  }
`;

// v2 (subgraph v0.0.7) variant. Differences from v1: FundsMovement has no
// `bondType` and no SERVICE_BOND_* rows — bonds live on the separate
// `bondMovements` ledger (queried alongside and merged during normalization);
// OLAS reward sweeps arrive pre-split as AGENT_OLAS_TO_MASTER (excluded by the
// category filter, matching v1's client-side hiding); service refs carry the
// numeric id in `serviceId`. On the Gnosis indexer both a desc sort on
// agentFundingEvents and its nested `transfers` time out, so the events come
// unsorted (rows are sorted client-side) and their legs come as the flat
// `agentFundingLegs` list, nested back during normalization.
const FETCH_TRANSACTION_HISTORY_QUERY_V2 = gql`
  query GetTransactionHistoryV2(
    $masterSafe: Bytes!
    $first: Int!
    $skip: Int!
  ) {
    masterSafe(id: $masterSafe) {
      id
      masterEoa
      owners
      threshold
      historyFloorBlock
      historyFloorTimestamp
    }
    fundsMovements(
      where: {
        masterSafe: $masterSafe
        category_in: [
          MASTER_FUNDING_IN
          AGENT_TO_MASTER
          MASTER_TO_AGENT
          MASTER_WITHDRAWAL
        ]
      }
      orderBy: blockTimestamp
      orderDirection: desc
      first: $first
      skip: $skip
    ) {
      id
      category
      source
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          serviceId
          agentIds
        }
      }
      service {
        id
        serviceId
        agentIds
      }
    }
    bondMovements(
      where: { masterSafe: $masterSafe }
      orderBy: blockTimestamp
      orderDirection: desc
      first: $first
      skip: $skip
    ) {
      id
      category
      source
      bondType
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          serviceId
          agentIds
        }
      }
      service {
        id
        serviceId
        agentIds
      }
    }
    agentFundingEvents(
      where: { masterSafe: $masterSafe }
      first: $first
      skip: $skip
    ) {
      id
      txHash
      blockTimestamp
      totalNativeAmount
      totalOlasAmount
    }
    agentFundingLegs: fundsMovements(
      where: { masterSafe: $masterSafe, agentFundingEvent_not: null }
      first: $first
      skip: $skip
    ) {
      id
      category
      source
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          serviceId
          agentIds
        }
      }
      service {
        id
        serviceId
        agentIds
      }
      agentFundingEvent {
        id
      }
    }
    _meta {
      block {
        number
        timestamp
      }
      hasIndexingErrors
    }
  }
`;

// sqd (SQD squid) variant — same selection set as v2, served over OpenReader.
// Dialect deltas: `limit`/`offset` for `first`/`skip`; `orderBy: field_DESC`;
// relation filters as `{ id_eq }`; singular lookups via `<entity>ById`.
// `masterSafeById` is aliased to `masterSafe` so the response wrapper matches
// v2; `_meta` has no OpenReader equivalent, so the squid's IndexerStatus
// singleton stands in and is mapped to SubgraphMeta during normalization.
// Ids are lowercase hex strings, hence `String!` variables rather than `Bytes!`.
const FETCH_TRANSACTION_HISTORY_QUERY_SQD = gql`
  query GetTransactionHistorySqd(
    $masterSafe: String!
    $limit: Int!
    $offset: Int!
  ) {
    masterSafe: masterSafeById(id: $masterSafe) {
      id
      masterEoa
      owners
      threshold
      historyFloorBlock
      historyFloorTimestamp
    }
    fundsMovements(
      where: {
        masterSafe: { id_eq: $masterSafe }
        category_in: [
          MASTER_FUNDING_IN
          AGENT_TO_MASTER
          MASTER_TO_AGENT
          MASTER_WITHDRAWAL
        ]
      }
      orderBy: blockTimestamp_DESC
      limit: $limit
      offset: $offset
    ) {
      id
      category
      source
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          serviceId
          agentIds
        }
      }
      service {
        id
        serviceId
        agentIds
      }
    }
    bondMovements(
      where: { masterSafe: { id_eq: $masterSafe } }
      orderBy: blockTimestamp_DESC
      limit: $limit
      offset: $offset
    ) {
      id
      category
      source
      bondType
      token
      amount
      from
      to
      blockTimestamp
      transactionHash
      agentSafe {
        id
        service {
          id
          serviceId
          agentIds
        }
      }
      service {
        id
        serviceId
        agentIds
      }
    }
    agentFundingEvents(
      where: { masterSafe: { id_eq: $masterSafe } }
      orderBy: blockTimestamp_DESC
      limit: $limit
      offset: $offset
    ) {
      id
      txHash
      blockTimestamp
      totalNativeAmount
      totalOlasAmount
      transfers {
        id
        category
        source
        token
        amount
        from
        to
        blockTimestamp
        transactionHash
        agentSafe {
          id
          service {
            id
            serviceId
            agentIds
          }
        }
        service {
          id
          serviceId
          agentIds
        }
      }
    }
    indexerStatus: indexerStatusById(id: "1") {
      blockNumber
      blockTimestamp
    }
  }
`;

const DEFAULT_PAGE_SIZE = 100;

type GetTransactionHistoryParams = {
  chainId: EvmChainId;
  masterSafe: Address;
  first?: number;
  skip?: number;
};

type TransactionHistoryPage = {
  response: TransactionHistoryResponse;
  // From the raw lists: normalization merges bonds into fundsMovements and
  // drops incomplete funding txs, so its lengths misreport the cap.
  isPageFull: boolean;
};

const isAnyListFull = (lists: unknown[][], first: number) =>
  lists.some((list) => list.length >= first);

const fetchPage = async ({
  chainId,
  masterSafe,
  first = DEFAULT_PAGE_SIZE,
  skip = 0,
}: GetTransactionHistoryParams): Promise<TransactionHistoryPage> => {
  const url = TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId];
  if (!url) {
    throw new Error(
      `No transaction-history subgraph configured for chain ${chainId}`,
    );
  }

  const lowered = masterSafe.toLowerCase();
  const revision = getTransactionHistorySchemaRevision(chainId);

  if (revision === 'sqd') {
    // OpenReader pages with limit/offset; the first/skip params stay so getAll
    // and callers are dialect-agnostic.
    const raw = await request(url, FETCH_TRANSACTION_HISTORY_QUERY_SQD, {
      masterSafe: lowered,
      limit: first,
      offset: skip,
    });
    const parsed = TransactionHistoryResponseSqdSchema.parse(raw);
    return {
      response: normalizeTransactionHistoryResponseSqd(parsed),
      isPageFull: isAnyListFull(
        [
          parsed.fundsMovements,
          parsed.bondMovements,
          parsed.agentFundingEvents,
        ],
        first,
      ),
    };
  }

  const variables = { masterSafe: lowered, first, skip };

  if (revision === 'v2') {
    const raw = await request(
      url,
      FETCH_TRANSACTION_HISTORY_QUERY_V2,
      variables,
    );
    const parsed = TransactionHistoryResponseV2Schema.parse(raw);
    return {
      response: normalizeTransactionHistoryResponseV2(parsed),
      isPageFull: isAnyListFull(
        [
          parsed.fundsMovements,
          parsed.bondMovements,
          parsed.agentFundingEvents,
          parsed.agentFundingLegs,
        ],
        first,
      ),
    };
  }

  const raw = await request(url, FETCH_TRANSACTION_HISTORY_QUERY, variables);
  const parsed = TransactionHistoryResponseSchema.parse(raw);
  return {
    response: parsed,
    isPageFull: isAnyListFull(
      [parsed.fundsMovements, parsed.agentFundingEvents],
      first,
    ),
  };
};

const get = async (
  params: GetTransactionHistoryParams,
): Promise<TransactionHistoryResponse> => (await fetchPage(params)).response;

// The Graph caps `first` at 1000 (OpenReader/sqd has no cap — 1000 is our own
// bound there). We fetch a single 1000-row page per list for now — plenty for
// the 10-at-a-time view and bounds gateway cost. Rows beyond 1000 per list are
// dropped (error logged): the oldest for sorted lists, an arbitrary set for the
// unsorted v2 agentFundingEvents and their legs. The real fix (server-side
// filtering of reward sweeps + pagination) is a subgraph follow-up. getAll keeps
// the page loop for that; on v2, legs must first be nested across all pages
// rather than per page (fetchPage) before MAX_PAGES can go up.
const PAGE_SIZE = 1000;
const MAX_PAGES = 1;

const getAll = async ({
  chainId,
  masterSafe,
}: Pick<
  GetTransactionHistoryParams,
  'chainId' | 'masterSafe'
>): Promise<TransactionHistoryResponse> => {
  // Defensive: the hook only enables the query when a URL exists for the chain.
  if (!TRANSACTION_HISTORY_SUBGRAPH_URLS_BY_EVM_CHAIN[chainId]) {
    throw new Error(
      `No transaction-history subgraph configured for chain ${chainId}`,
    );
  }

  let base: TransactionHistoryResponse | null = null;
  const fundsMovements: TransactionHistoryResponse['fundsMovements'] = [];
  const agentFundingEvents: TransactionHistoryResponse['agentFundingEvents'] =
    [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { response: res, isPageFull } = await fetchPage({
      chainId,
      masterSafe,
      first: PAGE_SIZE,
      skip: page * PAGE_SIZE,
    });

    // Singular fields (masterSafe, _meta) come from the first page.
    if (!base) base = res;
    fundsMovements.push(...res.fundsMovements);
    agentFundingEvents.push(...res.agentFundingEvents);

    if (!isPageFull) break;

    if (page === MAX_PAGES - 1) {
      console.error(
        `[TransactionHistory] hit the ${MAX_PAGES * PAGE_SIZE}-row pagination cap for ${masterSafe}; history may be truncated.`,
      );
    }
  }

  return {
    ...(base as TransactionHistoryResponse),
    fundsMovements,
    agentFundingEvents,
  };
};

export const TransactionHistoryService = { get, getAll };
