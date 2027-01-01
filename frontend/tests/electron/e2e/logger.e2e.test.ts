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
  const home = mkdtempSync(join(tmpdir(), 'pearl-logger-e2e-'));
  const logFolder = join(home, '.operate');

  afterAll(() => rmSync(home, { recursive: true, force: true }));

  // `/dev/full` is a device on which every write fails with ENOSPC; only Linux has it.
  it('go on in the other files when one cannot be written', async () => {
    mkdirSync(logFolder);
    symlinkSync('/dev/full', join(logFolder, 'electron.log'));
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
    expect(stderr).toContain('ENOSPC');
    const cli = readFileSync(join(logFolder, 'cli.log'), 'utf8');
    expect(cli.match(/cli line \d+$/gm)).toHaveLength(LINES);
  }, 40000);
});
