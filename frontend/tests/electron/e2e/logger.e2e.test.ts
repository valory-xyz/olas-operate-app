/**
 * @jest-environment node
 */
import { execFile } from 'child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const APP = join(__dirname, 'loggerApp.js');
const LINES = 3000;

describe('The logs, with the real winston', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'pearl-logger-e2e-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  const runApp = (...args: string[]) =>
    new Promise<string>((resolve, reject) => {
      execFile(
        process.execPath,
        [APP, String(LINES), ...args],
        {
          cwd: home,
          env: { ...process.env, HOME: home, NODE_ENV: 'production' },
          timeout: 30000,
          maxBuffer: 64 * 1024 * 1024,
        },
        (error, _stdout, errors) => (error ? reject(error) : resolve(errors)),
      );
    });

  // `/dev/full` is a device on which every write fails with ENOSPC; only Linux has it.
  it.each([
    ['written', '/dev/full', 'ENOSPC'],
    ['read', 'electron.log', 'ELOOP'],
  ])(
    'go on in cli.log when electron.log cannot be %s, and in electron.log once it can',
    async (_, target, code) => {
      const logFolder = join(home, '.operate');
      mkdirSync(logFolder);
      symlinkSync(target, join(logFolder, 'electron.log'));
      const stderr = await runApp();

      expect(stderr).toContain('Stopped writing electron.log');
      expect(stderr).toContain(code);
      const cli = readFileSync(join(logFolder, 'cli.log'), 'utf8');
      expect(cli.match(/cli line \d+$/gm)).toHaveLength(LINES);
      expect(cli).toContain(`Stopped writing electron.log (${code})`);
      const electron = readFileSync(join(logFolder, 'electron.log'), 'utf8');
      expect(electron).toMatch(
        new RegExp(
          `^\\S+ electron: Logging was interrupted \\(${code}\\)\n.*after the repair$`,
          'm',
        ),
      );
    },
    40000,
  );

  it('start once the log folder can be made', async () => {
    const logFolder = join(home, '.operate');
    const missing = join(home, 'missing');
    // No folder can be made where a link to nothing is.
    symlinkSync(missing, logFolder);
    const stderr = await runApp(missing);

    expect(stderr).toMatch(/Could not open electron\.log: Error: E[A-Z]+/);
    for (const level of ['cli', 'electron', 'next']) {
      const log = readFileSync(join(logFolder, `${level}.log`), 'utf8');
      expect(log).toContain(`${level}: Logging was interrupted (`);
      const linesOfOtherLevels = log
        .trim()
        .split('\n')
        .filter((line) => !line.includes(` ${level}: `));
      expect(linesOfOtherLevels).toEqual([]);
    }
    expect(readFileSync(join(logFolder, 'electron.log'), 'utf8')).toMatch(
      /after the repair$/m,
    );
  }, 40000);
});
