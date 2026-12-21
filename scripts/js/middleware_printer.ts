import { execFileSync } from 'child_process';
import path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../..');

/** The stdout of a `scripts/print_middleware_*.py` printer, run against the middleware pinned in `uv.lock`. */
export const runMiddlewarePrinter = (
  script: string,
  env?: NodeJS.ProcessEnv,
): string =>
  execFileSync(
    'uv',
    ['run', '--locked', 'python', path.join(REPO_ROOT, 'scripts', script)],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );

/** A printer's output parsed as JSON, or an error naming the printer; each caller checks the shape. */
export const parseMiddlewarePrinterJson = (
  script: string,
  raw: string,
): unknown => {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`${script} did not print JSON`, { cause: error });
  }
};
