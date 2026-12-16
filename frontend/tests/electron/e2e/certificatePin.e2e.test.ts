/**
 * @jest-environment node
 */
import { execFile } from 'child_process';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

const ROOT = join(__dirname, '../../../..');
const electronDir = dirname(
  require.resolve('electron/package.json', { paths: [ROOT] }),
);
const electronBinary = join(
  electronDir,
  'dist',
  readFileSync(join(electronDir, 'path.txt'), 'utf8').trim(),
);
const APP = join(__dirname, 'certificatePinApp.js');
const RESULT_PREFIX = 'E2E_RESULT ';

type Outcome = { ok?: unknown; error?: string };
type Result = {
  shutdown: Outcome;
  status: Outcome;
  otherPin: Outcome;
  stuck: Outcome & { seconds: number };
  tokenRequired: boolean;
  tokenNotRequired: boolean;
};

describe("The main process's middleware requests in Electron, with Pearl's own certificate", () => {
  const workDir = mkdtempSync(join(tmpdir(), 'pearl-cert-e2e-'));
  let result: Result;

  beforeAll(async () => {
    const output = await new Promise<string>((resolve, reject) => {
      execFile(
        electronBinary,
        ['--no-sandbox', '--ozone-platform=headless', '--disable-gpu', APP],
        { cwd: workDir, timeout: 60000 },
        (error, stdout, stderr) =>
          error
            ? reject(new Error(`${error}\n${stdout}\n${stderr}`))
            : resolve(stdout),
      );
    });
    const line = output
      .split('\n')
      .find((entry) => entry.startsWith(RESULT_PREFIX));
    if (!line) throw new Error(`No result:\n${output}`);
    result = JSON.parse(line.slice(RESULT_PREFIX.length));
  }, 90000);

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  it('reaches a server presenting the pinned certificate', () => {
    expect(result.shutdown).toEqual({ ok: { stopped: true } });
    expect(result.status).toEqual({ ok: 401 });
  });

  it('refuses a server presenting a certificate other than the pinned one', () => {
    expect(result.otherPin).toEqual({ error: 'ERR_CERT_NOT_PINNED' });
  });

  it('gives up on a server that never answers the handshake, after the connect timeout', () => {
    expect(result.stuck.error).toBe('UND_ERR_CONNECT_TIMEOUT');
    expect(result.stuck.seconds).toBeGreaterThanOrEqual(9);
    expect(result.stuck.seconds).toBeLessThanOrEqual(15);
  });

  it('tells a middleware that requires the launch token from one that does not', () => {
    expect(result.tokenRequired).toBe(true);
    expect(result.tokenNotRequired).toBe(false);
  });
});
