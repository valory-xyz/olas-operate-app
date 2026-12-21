import { withoutRpcVariables } from '../../../electron/utils/childProcessEnv';
import {
  compareRpcDefaults,
  parseMiddlewareRpcDefaults,
} from '../../../scripts/js/rpc_defaults';

jest.mock(
  'ethers-multicall',
  () =>
    jest.requireActual<typeof import('../mocks/ethersMulticall')>(
      '../mocks/ethersMulticall',
    ).ethersMulticallMock,
);
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));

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
          typeof import('../../../scripts/js/rpc_defaults')
        >('../../../scripts/js/rpc_defaults');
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

describe('parseMiddlewareRpcDefaults', () => {
  it('returns the chain-to-RPC object', () => {
    expect(
      parseMiddlewareRpcDefaults(JSON.stringify({ gnosis: 'https://g' })),
    ).toEqual({ gnosis: 'https://g' });
  });

  it.each([
    ['not JSON', 'nope', 'print_middleware_rpc_defaults.py did not print JSON'],
    ['not an object', JSON.stringify(['https://g']), 'name-to-URL'],
    ['null', 'null', 'name-to-URL'],
    ['a scalar', JSON.stringify('https://g'), 'name-to-URL'],
    ['a value not a string', JSON.stringify({ gnosis: 1 }), 'name-to-URL'],
  ])('names the problem when %s', (_case, raw, message) => {
    expect(() => parseMiddlewareRpcDefaults(raw)).toThrow(message);
  });
});
