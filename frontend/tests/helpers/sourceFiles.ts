import { readdirSync } from 'fs';
import { join } from 'path';

/** Every `.ts`/`.tsx` file under a directory, at any depth. */
export const listSourceFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => join(dir, name));
