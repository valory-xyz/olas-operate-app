import { readFileSync } from 'fs';
import { join } from 'path';

const ELECTRON = join(__dirname, '../../../electron');

const channels = (file: string, call: RegExp) =>
  [...readFileSync(join(ELECTRON, file), 'utf8').matchAll(call)]
    .map((match) => match[1])
    .sort();

describe("Connect's IPC channels", () => {
  it('are the same names in preload.js and main.js', () => {
    const invoked = channels(
      'preload.js',
      /ipcRenderer\.invoke\('(connect-[^']+)'\)/g,
    );
    const handled = channels('main.js', /ipcMain\.handle\('(connect-[^']+)'/g);
    expect(invoked).toEqual(['connect-get-settings', 'connect-start-session']);
    expect(handled).toEqual(invoked);
  });
});
