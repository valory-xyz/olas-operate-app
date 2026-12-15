import { buildDaemonEnv } from '../../../electron/utils/daemonEnv';

describe('buildDaemonEnv', () => {
  it('drops every *_RPC inherited from the user environment, in any case', () => {
    expect(
      buildDaemonEnv(
        { GNOSIS_RPC: 'https://user', base_rpc: 'https://user', HOME: '/h' },
        {},
      ),
    ).toEqual({ HOME: '/h' });
  });

  it("passes the build's *_RPC values, over the user's", () => {
    expect(
      buildDaemonEnv(
        { GNOSIS_RPC: 'https://user', HOME: '/h' },
        { GNOSIS_RPC: 'https://build', NODE_ENV: 'production' },
      ),
    ).toEqual({ GNOSIS_RPC: 'https://build', HOME: '/h' });
  });

  it("takes nothing else from the build's env file", () => {
    expect(buildDaemonEnv({}, { IS_STAGING: 'true', GH_TOKEN: 'x' })).toEqual(
      {},
    );
  });
});
