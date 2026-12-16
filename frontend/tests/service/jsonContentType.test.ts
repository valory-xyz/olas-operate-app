import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '../..');
const SOURCE_DIRS = ['service', 'hooks', 'context', 'components', 'utils'];
const WRITE_METHOD = /method: '(POST|PUT|PATCH|DELETE)'/g;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

/** The `fetch(...)` call around a `method:` match, cut at the next `fetch(`. */
const fetchCallAround = (source: string, index: number) => {
  const nextFetch = source.indexOf('fetch(', index);
  return source.slice(
    Math.max(source.lastIndexOf('fetch(', index), 0),
    nextFetch === -1 ? undefined : nextFetch,
  );
};

describe('middleware writes', () => {
  it('every POST/PUT/PATCH/DELETE sends a JSON Content-Type', () => {
    const missing = SOURCE_DIRS.flatMap((dir) =>
      sourceFiles(join(ROOT, dir)).flatMap((file) => {
        const source = readFileSync(file, 'utf8');
        return [...source.matchAll(WRITE_METHOD)]
          .filter(
            (match) =>
              !/CONTENT_TYPE_JSON_UTF8|'Content-Type': 'application\/json/.test(
                fetchCallAround(source, match.index ?? 0),
              ),
          )
          .map((match) => {
            const line = source.slice(0, match.index).split('\n').length;
            return `${relative(ROOT, file)}:${line}`;
          });
      }),
    );
    expect(missing).toEqual([]);
  });
});
