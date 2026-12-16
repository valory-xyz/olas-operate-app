const { bearerAuthorization } = require('./launchConfig');

/** The kill route runs only if the middleware still answers on `/api`. */
const stopBackend = async ({
  backendUrl,
  token,
  fetch,
  readKillSecret,
  logger,
  stringify,
}) => {
  try {
    logger.electron('Killing backend server by shutdown endpoint!');
    const result = await fetch(
      `${backendUrl}/shutdown`,
      token
        ? { headers: { Authorization: bearerAuthorization(token) } }
        : undefined,
    );
    logger.electron(
      `Backend stopped with result: ${stringify(await result.json())}`,
    );
  } catch (e) {
    logger.electron(`Backend stopped with error: ${stringify(e)}`);
  }

  try {
    await fetch(`${backendUrl}/api`);
  } catch (e) {
    logger.electron(`Backend not running: ${stringify(e)}`);
    return;
  }

  try {
    logger.electron('Killing backend server!');
    await fetch(`${backendUrl}/${readKillSecret()}`);
  } catch (e) {
    logger.electron(`Failed to kill backend: ${stringify(e)}`);
  }
};

module.exports = { stopBackend };
