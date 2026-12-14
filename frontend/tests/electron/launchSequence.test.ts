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
      expect(body(signature)).toMatch(
        /sendLaunchConfig\(\s*operateDaemon,\s*buildLaunchConfig\(launchToken, pearlOrigin\(\)\),\s*logger,\s*reject,\s*\)/,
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

  it("installs the token header on the main window's session for its own page", () => {
    expect(main).toMatch(
      /installTokenHeader\(mainWindow\.webContents\.session, \{\s*middlewareOrigin: backendUrl\(\),\s*pearlOrigin: pearlOrigin\(\),\s*token: launchToken,\s*getMainWebContentsId: \(\) => mainWindow\?\.webContents\.id,/,
    );
  });

  it('uses the token only for stdin, the header and /shutdown', () => {
    const uses = main
      .split('\n')
      .filter((line) => line.includes('launchToken'))
      .map((line) => line.trim());
    expect(uses).toEqual([
      'const launchToken = createLaunchToken();',
      'token: launchToken,',
      'token: launchToken,',
      'buildLaunchConfig(launchToken, pearlOrigin()),',
      'buildLaunchConfig(launchToken, pearlOrigin()),',
    ]);
  });

  it('frees the port at start-up only, never at quit', () => {
    const startup = main.slice(
      main.indexOf("ipcMain.on('check'"),
      main.indexOf('// APP-SPECIFIC EVENTS'),
    );
    expect(startup).toContain('await stopLeftoverBackend();');
    const quit = body('async function beforeQuit(');
    expect(quit).toContain('await stopBackend();');
    expect(quit).not.toMatch(/stopLeftoverBackend|freePort/);
  });

  it('kills a port holder only in production, and only the middleware binary', () => {
    const leftover = body('async function stopLeftoverBackend(');
    expect(leftover).toMatch(/await stopBackend\(\);\s*if \(isDev\) return;/);
    expect(leftover).toContain('MIDDLEWARE_BINARY_NAMES.includes(');
    expect(main).toContain('(await execFileAsync(file, args)).stdout');
  });
});
