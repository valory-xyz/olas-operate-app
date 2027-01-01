const fs = require('fs');

const DEFAULT_APP_SETTINGS = { app_auto_start: true };

const parseSettings = (content) => {
  try {
    const settings = JSON.parse(content);
    return typeof settings?.app_auto_start === 'boolean' ? settings : null;
  } catch {
    return null;
  }
};

/**
 * Never throws; null for a file that cannot be read, as it may still hold the user's choice.
 * @param {string} file
 * @param {{ electron: (message: string) => void }} logger
 * @returns {{ app_auto_start: boolean } | null}
 */
const loadAppSettings = (file, logger) => {
  try {
    const settings = parseSettings(fs.readFileSync(file, 'utf8'));
    if (settings) return settings;
    logger.electron('The app settings file is damaged; using the defaults');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      logger.electron(`Could not read the app settings (${error.code})`);
      return null;
    }
    logger.electron('Creating the app settings file');
  }
  try {
    fs.writeFileSync(file, JSON.stringify(DEFAULT_APP_SETTINGS));
  } catch (error) {
    logger.electron(`Could not write the app settings (${error.code})`);
  }
  return DEFAULT_APP_SETTINGS;
};

module.exports = { loadAppSettings };
