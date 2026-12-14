/**
 * @jest-environment node
 */
import { execFile } from 'child_process';
import { randomBytes } from 'crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/** Runs with the root tree's Electron: `yarn test:e2e:electron`. */
const ROOT = join(__dirname, '../../../..');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const electronBinary: string = require(
  require.resolve('electron', { paths: [ROOT] }),
);
const APP = join(__dirname, 'tokenHeaderApp.js');

type Received = Record<
  string,
  { authorization: string; origin: string | null }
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
        (_error, stdout, stderr) => resolve(`${stdout}\n${stderr}`),
      );
    });
    const resultLine = output
      .split('\n')
      .find((line) => line.startsWith('E2E_RESULT '));
    received = resultLine ? JSON.parse(resultLine.slice(11)) : {};
  }, 90000);

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  it("reaches the stand-in middleware from the main window's page", () => {
    expect(received.main).toEqual({
      authorization: 'launch-token',
      origin: expect.stringMatching(/^http:\/\/localhost:\d+$/),
    });
  });

  it.each([
    ['the agent UI view', 'agent-ui'],
    ["a frame inside the main window's page", 'subframe'],
    ['the on-ramp popup', 'popup'],
  ])('is not sent from %s', (_name, caller) => {
    expect(received[caller]).toEqual(
      expect.objectContaining({ authorization: 'none' }),
    );
  });

  it("is never logged: not in Electron's output or log files", () => {
    expect(output).not.toContain(token);
    filesUnder(workDir)
      .filter((file) => file.endsWith('.log'))
      .forEach((file) => {
        expect(readFileSync(file, 'utf8')).not.toContain(token);
      });
  });
});
