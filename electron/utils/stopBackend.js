/** Asks the middleware to stop: `/shutdown` with this launch's token, then the token-free kill route. */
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
    const result = await fetch(`${backendUrl}/shutdown`, {
      headers: { Authorization: `Bearer ${token}` },
    });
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
