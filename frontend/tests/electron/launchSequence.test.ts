import { readFileSync } from 'fs';
import { join } from 'path';

const main = readFileSync(join(__dirname, '../../../electron/main.js'), 'utf8');

const body = (signature: string) => {
  const start = main.indexOf(signature);
  expect(start).toBeGreaterThan(-1);
  return main.slice(start, main.indexOf('\n}\n', start));
};

describe('middleware launch sequence in main.js', () => {
  it.each(['async function launchDaemon(', 'async function launchDaemonDev('])(
    '%s sends the launch config and fails the launch if the daemon exits',
    (signature) => {
      expect(body(signature)).toContain(
        'sendLaunchConfig(operateDaemon, reject);',
      );
    },
  );

  it('the launch config carries the token and the chosen Next port', () => {
    const handshake = body('function sendLaunchConfig(');
    expect(handshake).toContain(
      'writeLaunchConfig(daemon, buildLaunchConfig(launchToken, nextPort()));',
    );
    expect(handshake).toMatch(/daemon\.on\('exit'[\s\S]*onExit\(new Error\(/);
  });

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

  it("installs the token header on the main window's session for its own page", () => {
    expect(main).toMatch(
      /installTokenHeader\(mainWindow\.webContents\.session, \{\s*middlewareOrigin: backendUrl\(\),\s*pearlOrigin: new URL\(nextUrl\(\)\)\.origin,\s*token: launchToken,\s*getMainWebContentsId: \(\) => mainWindow\?\.webContents\.id,/,
    );
  });

  it('uses the token only for stdin, the header and /shutdown', () => {
    const uses = main
      .split('\n')
      .filter((line) => line.includes('launchToken'))
      .map((line) => line.trim());
    expect(uses).toEqual([
      'const launchToken = createLaunchToken();',
      'headers: { Authorization: `Bearer ${launchToken}` },',
      'token: launchToken,',
      'writeLaunchConfig(daemon, buildLaunchConfig(launchToken, nextPort()));',
    ]);
  });
});
