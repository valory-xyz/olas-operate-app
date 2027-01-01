import fs from 'fs';
import os from 'os';
import path from 'path';

import type * as AppSettingsModule from '../../../electron/utils/appSettings';

const { loadAppSettings } = jest.requireActual<typeof AppSettingsModule>(
  '../../../electron/utils/appSettings',
);

const DEFAULTS = { app_auto_start: true };

describe('loadAppSettings', () => {
  const logger = { electron: jest.fn() };
  let folder: string;
  let file: string;

  beforeEach(() => {
    logger.electron.mockClear();
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'app-settings-'));
    file = path.join(folder, 'app_settings.json');
  });
  afterEach(() => fs.rmSync(folder, { recursive: true }));

  it('keeps what the user chose', () => {
    fs.writeFileSync(file, '{"app_auto_start": false}');
    expect(loadAppSettings(file, logger)).toEqual({ app_auto_start: false });
    expect(logger.electron).not.toHaveBeenCalled();
  });

  it('creates a missing file with the defaults', () => {
    expect(loadAppSettings(file, logger)).toEqual(DEFAULTS);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(DEFAULTS);
  });

  it.each(['', '{"app_auto', 'null', '[]', '{"app_auto_start": "yes"}'])(
    'replaces a damaged file (%j) with the defaults, and logs it',
    (content) => {
      fs.writeFileSync(file, content);
      expect(loadAppSettings(file, logger)).toEqual(DEFAULTS);
      expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(DEFAULTS);
      expect(logger.electron).toHaveBeenCalledWith(
        'The app settings file is damaged; using the defaults',
      );
    },
  );

  it('uses the defaults when the file cannot be read, without writing', () => {
    fs.mkdirSync(file);
    expect(loadAppSettings(file, logger)).toEqual(DEFAULTS);
    expect(logger.electron.mock.calls).toEqual([
      ['Could not read the app settings (EISDIR); using the defaults'],
    ]);
  });

  it('uses the defaults when the file cannot be written', () => {
    const inMissingFolder = path.join(folder, 'missing', 'app_settings.json');
    expect(loadAppSettings(inMissingFolder, logger)).toEqual(DEFAULTS);
    expect(logger.electron).toHaveBeenCalledWith(
      'Could not write the app settings (ENOENT)',
    );
  });
});
