import { readFileSync } from 'fs';
import { join } from 'path';

const main = readFileSync(join(__dirname, '../../../electron/main.js'), 'utf8');

const body = (name: string) => {
  const start = main.indexOf(`async function ${name}(`);
  expect(start).toBeGreaterThan(-1);
  return main.slice(start, main.indexOf('\n}\n', start));
};

describe('middleware launch sequence in main.js', () => {
  it.each(['launchDaemon', 'launchDaemonDev'])(
    '%s writes the launch config with the chosen Next port',
    (name) => {
      expect(body(name)).toMatch(
        /writeLaunchConfig\(\s*operateDaemon,\s*buildLaunchConfig\(launchToken, nextPort\(\)\),?\s*\)/,
      );
    },
  );

  it.each([
    [
      'prod',
      'appConfig.ports.prod.next = await findAvailablePort',
      'await launchDaemon()',
    ],
    [
      'dev',
      'appConfig.ports.dev.next = await findAvailablePort',
      'await launchDaemonDev()',
    ],
  ])(
    '%s picks the Next port before starting the daemon',
    (_mode, pick, launch) => {
      const picked = main.indexOf(pick);
      expect(picked).toBeGreaterThan(-1);
      expect(main.indexOf(launch)).toBeGreaterThan(picked);
    },
  );

  it('uses the token only for stdin, the header and /shutdown', () => {
    const uses = main
      .split('\n')
      .filter((line) => line.includes('launchToken'))
      .map((line) => line.trim());
    expect(uses).toEqual([
      'const launchToken = createLaunchToken();',
      'headers: { Authorization: `Bearer ${launchToken}` },',
      'token: launchToken,',
      'buildLaunchConfig(launchToken, nextPort()),',
      'buildLaunchConfig(launchToken, nextPort()),',
    ]);
  });
});
