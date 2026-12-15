/**
 * @jest-environment node
 */
import { execFile } from 'child_process';
import { randomBytes } from 'crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

const ROOT = join(__dirname, '../../../..');
/** The root tree's Electron binary, as its package's own `index.js` finds it. */
const electronDir = dirname(
  require.resolve('electron/package.json', { paths: [ROOT] }),
);
const electronBinary = join(
  electronDir,
  'dist',
  readFileSync(join(electronDir, 'path.txt'), 'utf8').trim(),
);
const APP = join(__dirname, 'tokenHeaderApp.js');
const RESULT_PREFIX = 'E2E_RESULT ';

type Received = Record<
  string,
  { authorization: string; origin?: string | null; error?: string }
>;

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = join(dir, name);
    return statSync(file).isDirectory() ? filesUnder(file) : [file];
  });

describe('Authorization header on a real cross-origin fetch in Electron', () => {
  const token = randomBytes(32).toString('base64url');
  const workDir = mkdtempSync(join(tmpdir(), 'pearl-token-e2e-'));
  let received: Received;
  let output: string;

  beforeAll(async () => {
    let launchError: Error | null = null;
    output = await new Promise<string>((resolve) => {
      execFile(
        electronBinary,
        ['--no-sandbox', '--ozone-platform=headless', '--disable-gpu', APP],
        {
          cwd: workDir,
          timeout: 60000,
          env: {
            ...process.env,
            NODE_ENV: 'development',
            E2E_LAUNCH_TOKEN: token,
          },
        },
        (error, stdout, stderr) => {
          launchError = error;
          resolve(`${stdout}\n${stderr}`);
        },
      );
    });
    const resultLine = output
      .split('\n')
      .find((line) => line.startsWith(RESULT_PREFIX));
    if (launchError || !resultLine) {
      throw new Error(
        `Electron run failed (${launchError ?? 'no result'}):\n${output}`,
      );
    }
    received = JSON.parse(resultLine.slice(RESULT_PREFIX.length));
  }, 90000);

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  it("reaches the stand-in middleware from the main window's page", () => {
    expect(received.main).toEqual({
      authorization: 'launch-token',
      origin: expect.stringMatching(/^http:\/\/localhost:\d+$/),
    });
  });

  it("is not sent from a frame inside the main window's page", () => {
    expect(received.subframe).toEqual(
      expect.objectContaining({ authorization: 'none' }),
    );
  });

  it.each([
    ['the agent UI view', 'agent-ui'],
    ['the on-ramp popup', 'popup'],
  ])(
    "is not sent from %s, whose session refuses the middleware's certificate",
    (_name, caller) => {
      expect(received[caller]).toEqual({
        authorization: 'not-delivered',
        error: expect.stringMatching(/^net::ERR_CERT_/),
      });
    },
  );

  it("is never logged: not in Electron's output or log files", () => {
    expect(output).not.toContain(token);
    filesUnder(workDir)
      .filter((file) => file.endsWith('.log'))
      .forEach((file) => {
        expect(readFileSync(file, 'utf8')).not.toContain(token);
      });
  });
});
