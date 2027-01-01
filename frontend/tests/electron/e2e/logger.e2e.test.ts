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

  // `/dev/full` is a device on which every write fails with ENOSPC; only Linux has it.
  it.each([
    ['written', '/dev/full', 'ENOSPC'],
    ['read', 'electron.log', 'ELOOP'],
  ])(
    'go on in the other files when one cannot be %s, and in that one once it can',
    async (_, target, code) => {
      const logFolder = join(home, '.operate');
      mkdirSync(logFolder);
      symlinkSync(target, join(logFolder, 'electron.log'));
      const stderr = await new Promise<string>((resolve, reject) => {
        execFile(
          process.execPath,
          [APP, String(LINES)],
          {
            cwd: home,
            env: { ...process.env, HOME: home, NODE_ENV: 'production' },
            timeout: 30000,
            maxBuffer: 64 * 1024 * 1024,
          },
          (error, _stdout, errors) => (error ? reject(error) : resolve(errors)),
        );
      });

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
});
