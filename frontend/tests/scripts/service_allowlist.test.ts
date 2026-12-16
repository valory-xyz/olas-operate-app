import { withoutRpcVariables } from '../../../electron/utils/childProcessEnv';
import {
  AllowlistEntry,
  buildServiceAllowlist,
  compareRpcDefaults,
  diffServiceAllowlists,
  parseMiddlewareAllowlistOutput,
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

  it('lists per chain when only some chains get the template value', () => {
    const gnosisOnly = JSON.stringify({ gnosis: { a: 1 } });
    const template: ServiceTemplate = {
      ...CONNECT_SERVICE_TEMPLATE,
      configurations: {
        gnosis: CONNECT_SERVICE_TEMPLATE.configurations.gnosis,
        base: CONNECT_SERVICE_TEMPLATE.configurations.base,
      },
      env_variables: {
        FUND_REQUIREMENTS: {
          ...CONNECT_SERVICE_TEMPLATE.env_variables.FUND_REQUIREMENTS,
          value: gnosisOnly,
        },
      },
    };

    expect(
      entryFor([template], template.hash)?.env_variables.FUND_REQUIREMENTS,
    ).toEqual({
      provision_type: 'fixed',
      value_by_chain: { gnosis: gnosisOnly, base: '{}' },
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

  it('names a template env variable the middleware does not list', () => {
    const [name, ...kept] = Object.keys(entry.env_variables);
    const changed = {
      version: 1 as const,
      services: [
        {
          ...entry,
          env_variables: Object.fromEntries(
            kept.map((key) => [key, entry.env_variables[key]]),
          ),
        },
      ],
    };

    expect(diffServiceAllowlists(allowlist, changed)).toEqual([
      `${entry.hash}: env variable ${name} differs`,
    ]);
  });

  it('names a release that differs under the same hash', () => {
    const changed = {
      version: 1 as const,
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

  it('names a Pearl chain the middleware has no default for', () => {
    expect(compareRpcDefaults({ celo: 'https://c' }, {})).toEqual([
      'celo: Pearl https://c != middleware (none)',
    ]);
  });

  it('covers every chain Pearl configures, with defaults when no override is set', () => {
    const original = process.env;
    process.env = withoutRpcVariables(original) as NodeJS.ProcessEnv;
    let defaults: Record<string, string> = {};
    let chains: string[] = [];
    try {
      jest.isolateModules(() => {
        const script = jest.requireActual<
          typeof import('../../../scripts/js/service_allowlist')
        >('../../../scripts/js/service_allowlist');
        const config = jest.requireActual<typeof import('../../config/chains')>(
          '../../config/chains',
        );
        defaults = script.appRpcDefaults();
        chains = Object.values(config.CHAIN_CONFIG).map(
          (c) => c.middlewareChain,
        );
      });
    } finally {
      process.env = original;
    }

    expect(Object.keys(defaults).sort()).toEqual([...chains].sort());
    expect(defaults.mode).toBe('https://mainnet.mode.network');
    expect(defaults.gnosis).toBe(
      'https://proxy.autonolas.tech/pearl/gnosis-rpc',
    );
  });
});

describe('parseMiddlewareAllowlistOutput', () => {
  const allowlist = serializeServiceAllowlist(
    buildServiceAllowlist([PREDICT_SERVICE_TEMPLATE]),
  );
  const output = (overrides: Record<string, unknown> = {}) =>
    JSON.stringify({
      allowlist,
      default_rpcs: { gnosis: 'https://g' },
      ...overrides,
    });

  it('returns the file text, its parsed list and the RPC defaults', () => {
    const parsed = parseMiddlewareAllowlistOutput(output());

    expect(parsed.allowlist).toBe(allowlist);
    expect(parsed.parsedAllowlist.services[0].hash).toBe(
      PREDICT_SERVICE_TEMPLATE.hash,
    );
    expect(parsed.default_rpcs).toEqual({ gnosis: 'https://g' });
  });

  it.each([
    ['not JSON', 'nope', 'did not print JSON'],
    ['no allowlist text', output({ allowlist: 1 }), 'no allowlist file text'],
    [
      'RPC defaults not strings',
      output({ default_rpcs: { gnosis: 1 } }),
      'name-to-URL',
    ],
    [
      'allowlist not JSON',
      output({ allowlist: '{' }),
      'service allowlist is not JSON',
    ],
    [
      'allowlist without services',
      output({ allowlist: JSON.stringify({ version: 1 }) }),
      'is not version 1 with a services list',
    ],
    [
      'allowlist is null',
      output({ allowlist: 'null' }),
      'is not version 1 with a services list',
    ],
    [
      'another version',
      output({ allowlist: JSON.stringify({ version: 2, services: [] }) }),
      'is not version 1 with a services list',
    ],
    ...[
      { hash: 'h', agent_release: null, env_variables: {} },
      { hash: 'h', agent_release: {}, env_variables: [] },
      { agent_release: {}, env_variables: {} },
    ].map((entry) => [
      `an entry has ${JSON.stringify(entry)}`,
      output({ allowlist: JSON.stringify({ version: 1, services: [entry] }) }),
      'is not version 1 with a services list',
    ]),
  ])('names the problem when %s', (_case, raw, message) => {
    expect(() => parseMiddlewareAllowlistOutput(raw)).toThrow(message);
  });
});
