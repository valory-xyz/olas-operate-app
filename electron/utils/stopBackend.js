const unique = (values) => [...new Set(values)];

const toPids = (values) =>
  unique(values.map(Number).filter((pid) => Number.isInteger(pid) && pid > 0));

/** PIDs listening on `port`: `lsof` on macOS and Linux, `netstat` on Windows. */
const findPortHolderPids = async (port, { platform, execFile }) => {
  if (platform === 'win32') {
    const output = await execFile('netstat', ['-ano', '-p', 'tcp']);
    return toPids(
      output
        .split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/))
        .filter(
          ([, localAddress, , state]) =>
            state === 'LISTENING' && localAddress?.endsWith(`:${port}`),
        )
        .map((columns) => columns[4]),
    );
  }
  // lsof exits non-zero when nothing listens on the port.
  const output = await execFile('lsof', [
    '-nP',
    `-iTCP:${port}`,
    '-sTCP:LISTEN',
    '-t',
  ]).catch(() => '');
  return toPids(output.split(/\s+/).filter(Boolean));
};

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
    logger.electron('Killing backend server!');
    await fetch(`${backendUrl}/${readKillSecret()}`);
  } catch (e) {
    logger.electron(`Backend not running: ${stringify(e)}`);
  }
};

/**
 * Waits for `port` to free up after a shutdown, then kills whatever still
 * holds it, so a middleware left over from an earlier launch never blocks start-up.
 */
const freePort = async ({
  port,
  isPortAvailable,
  findPortHolderPids: findPids,
  killPid,
  sleep,
  logger,
  timeoutMs = 15000,
  intervalMs = 500,
}) => {
  for (let waited = 0; waited < timeoutMs; waited += intervalMs) {
    if (await isPortAvailable(port)) return;
    await sleep(intervalMs);
  }
  if (await isPortAvailable(port)) return;

  const pids = await findPids(port).catch((error) => {
    logger.electron(`Could not list processes on port ${port}: ${error}`);
    return [];
  });
  logger.electron(
    `Port ${port} still in use after shutdown; killing: ${pids.join(', ') || 'none found'}`,
  );
  pids.forEach((pid) => {
    try {
      killPid(pid);
    } catch (error) {
      logger.electron(`Failed to kill process ${pid}: ${error}`);
    }
  });
};

module.exports = { findPortHolderPids, stopBackend, freePort };
