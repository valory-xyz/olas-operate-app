import {
  AllowlistEntry,
  appRpcDefaults,
  buildServiceAllowlist,
  compareRpcDefaults,
  diffServiceAllowlists,
  serializeServiceAllowlist,
} from '../../../scripts/js/service_allowlist';
import { MiddlewareChain } from '../../constants/chains';
import { SERVICE_TEMPLATES } from '../../constants/serviceTemplates';
import {
  CONNECT_SERVICE_TEMPLATE,
  connectFundRequirementsFor,
} from '../../constants/serviceTemplates/service/connect';
import { PREDICT_SERVICE_TEMPLATE } from '../../constants/serviceTemplates/service/trader';
import { ServiceTemplate } from '../../types/Service';

jest.mock(
  'ethers-multicall',
  () =>
    jest.requireActual<typeof import('../mocks/ethersMulticall')>(
      '../mocks/ethersMulticall',
    ).ethersMulticallMock,
);
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

const entryFor = (
  templates: ServiceTemplate[],
  hash: string,
): AllowlistEntry | undefined =>
  buildServiceAllowlist(templates).services.find((e) => e.hash === hash);

describe('buildServiceAllowlist', () => {
  it('includes every template, retired and creation-blocked agents too', () => {
    const hashes = buildServiceAllowlist(SERVICE_TEMPLATES).services.map(
      (e) => e.hash,
    );

    expect(new Set(hashes)).toEqual(
      new Set(SERVICE_TEMPLATES.map((t) => t.hash)),
    );
  });

  it('lists the agent release and each env variable with its provision type', () => {
    const entry = entryFor(
      [PREDICT_SERVICE_TEMPLATE],
      PREDICT_SERVICE_TEMPLATE.hash,
    );

    expect(entry?.agent_release).toEqual(
      PREDICT_SERVICE_TEMPLATE.agent_release,
    );
    for (const [name, variable] of Object.entries(
      PREDICT_SERVICE_TEMPLATE.env_variables,
    )) {
      expect(entry?.env_variables[name]).toEqual(
        variable.provision_type === 'fixed'
          ? { provision_type: 'fixed', value: variable.value }
          : { provision_type: variable.provision_type },
      );
    }
  });

  it("narrows Connect's FUND_REQUIREMENTS per chain, as Pearl sends it at create", () => {
    const entry = entryFor(
      [CONNECT_SERVICE_TEMPLATE],
      CONNECT_SERVICE_TEMPLATE.hash,
    );
    const chains = Object.keys(
      CONNECT_SERVICE_TEMPLATE.configurations,
    ) as MiddlewareChain[];

    expect(entry?.env_variables.FUND_REQUIREMENTS).toEqual({
      provision_type: 'fixed',
      value_by_chain: Object.fromEntries(
        chains.map((chain) => [chain, connectFundRequirementsFor(chain)]),
      ),
    });
  });

  it('lists per chain a value narrowed on a single-chain template', () => {
    const singleChain: ServiceTemplate = {
      ...CONNECT_SERVICE_TEMPLATE,
      configurations: {
        gnosis: CONNECT_SERVICE_TEMPLATE.configurations.gnosis,
      },
    };

    expect(
      entryFor([singleChain], singleChain.hash)?.env_variables
        .FUND_REQUIREMENTS,
    ).toEqual({
      provision_type: 'fixed',
      value_by_chain: { gnosis: connectFundRequirementsFor('gnosis') },
    });
  });

  it('lists a hash two templates share once, when their entries are equal', () => {
    expect(
      buildServiceAllowlist([
        PREDICT_SERVICE_TEMPLATE,
        PREDICT_SERVICE_TEMPLATE,
      ]).services,
    ).toHaveLength(1);
  });

  it('rejects a shared hash with different specs', () => {
    const other: ServiceTemplate = {
      ...PREDICT_SERVICE_TEMPLATE,
      agent_release: {
        ...PREDICT_SERVICE_TEMPLATE.agent_release,
        repository: {
          ...PREDICT_SERVICE_TEMPLATE.agent_release.repository,
          version: 'v0.0.1',
        },
      },
    };

    expect(() =>
      buildServiceAllowlist([PREDICT_SERVICE_TEMPLATE, other]),
    ).toThrow(PREDICT_SERVICE_TEMPLATE.hash);
  });
});

describe('serializeServiceAllowlist', () => {
  it('sorts keys and entries, indents by 2 and ends with a newline', () => {
    const text = serializeServiceAllowlist({
      version: 1,
      services: [
        {
          hash: 'b',
          env_variables: { Z: { provision_type: 'user' } },
          agent_release: {
            repository: { version: 'v1', owner: 'o', name: 'n' },
            is_aea: true,
          },
        },
      ],
    });

    expect(text).toBe(
      [
        '{',
        '  "services": [',
        '    {',
        '      "agent_release": {',
        '        "is_aea": true,',
        '        "repository": {',
        '          "name": "n",',
        '          "owner": "o",',
        '          "version": "v1"',
        '        }',
        '      },',
        '      "env_variables": {',
        '        "Z": {',
        '          "provision_type": "user"',
        '        }',
        '      },',
        '      "hash": "b"',
        '    }',
        '  ],',
        '  "version": 1',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('orders entries by hash, whatever the template order', () => {
    const hashes = [
      PREDICT_SERVICE_TEMPLATE.hash,
      CONNECT_SERVICE_TEMPLATE.hash,
    ];
    const services = buildServiceAllowlist([
      PREDICT_SERVICE_TEMPLATE,
      CONNECT_SERVICE_TEMPLATE,
    ]).services;

    expect(services.map((e) => e.hash)).toEqual([...hashes].sort());
    expect(hashes).not.toEqual([...hashes].sort());
  });
});

describe('diffServiceAllowlists', () => {
  const allowlist = buildServiceAllowlist([PREDICT_SERVICE_TEMPLATE]);
  const [entry] = allowlist.services;

  it('names nothing when the lists are equal', () => {
    expect(diffServiceAllowlists(allowlist, allowlist)).toEqual([]);
  });

  it('names the hash or env variable that differs', () => {
    const changed = {
      version: 1 as const,
      services: [
        {
          ...entry,
          env_variables: {
            ...entry.env_variables,
            EXTRA: { provision_type: 'user' as const },
          },
        },
        { ...entry, hash: 'bafybeiother' },
      ],
    };

    expect(diffServiceAllowlists(allowlist, changed)).toEqual([
      `${entry.hash}: env variable EXTRA differs`,
      "bafybeiother: not in Pearl's templates",
    ]);
    expect(
      diffServiceAllowlists(allowlist, { version: 1, services: [] }),
    ).toEqual([`${entry.hash}: missing from the middleware`]);
  });

  it('names a release that differs under the same hash, and the version', () => {
    const changed = {
      version: 2 as unknown as 1,
      services: [
        {
          ...entry,
          agent_release: {
            ...entry.agent_release,
            repository: {
              ...entry.agent_release.repository,
              version: 'v0.0.1',
            },
          },
        },
      ],
    };

    expect(diffServiceAllowlists(allowlist, changed)).toEqual([
      'version: 1 != 2',
      `${entry.hash}: agent_release differs`,
    ]);
  });
});

describe('compareRpcDefaults', () => {
  it('names each chain whose default differs, ignoring chains only the middleware has', () => {
    expect(
      compareRpcDefaults(
        { gnosis: 'https://a', mode: 'https://m' },
        { gnosis: 'https://b', mode: 'https://m', solana: 'https://s' },
      ),
    ).toEqual(['gnosis: Pearl https://a != middleware https://b']);
  });

  it('covers every chain Pearl configures, Mode included', () => {
    expect(appRpcDefaults().mode).toBe('https://mainnet.mode.network');
  });
});
