const net = require('net');
const path = require('path');
const { ERROR_ADDRESS_IN_USE } = require('./constants');

/**
 * Finds an available port within the specified range, excluding specified ports.
 * @param {number} startPort - The start of the port range.
 * @param {number} endPort - The end of the port range.
 * @param {Array<number>} excludePorts - An array of ports to be skipped.
 * @returns {Promise<number>} The first available port found within the range that's not excluded.
 */
function findAvailablePort({ startPort, endPort, excludePorts = [] }) {
  return new Promise((resolve, reject) => {
    let currentPort = startPort;

    const tryPort = (port) => {
      if (excludePorts.includes(port)) {
        if (currentPort < endPort) {
          tryPort(++currentPort);
        } else {
          reject(
            new Error(
              `Unable to find an available port between ${startPort} and ${endPort} excluding specified ports.`,
            ),
          );
        }
        return;
      }

      const server = net.createServer();

      server.listen(port, () => {
        server.close(() => {
          resolve(port);
        });
      });

      server.on('error', (err) => {
        if (err.code === ERROR_ADDRESS_IN_USE && currentPort < endPort) {
          // Try the next port if the current one is in use or excluded
          tryPort(++currentPort);
        } else {
          reject(
            new Error(
              `Unable to find an available port between ${startPort} and ${endPort} excluding specified ports.`,
            ),
          );
        }
      });
    };

    tryPort(currentPort);
  });
}

/**
 * Checks if a port is available.
 * @param {number} port - The port to check.
 * @returns {Promise<boolean>} Whether the port is available.
 */
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.listen(port, () => {
      server.close(() => {
        resolve(true);
      });
    });

    server.on('error', () => {
      resolve(false);
    });
  });
}

const timedExecFile = (execFileAsync, timeoutMs) => async (file, args) =>
  (
    await execFileAsync(file, args, {
      timeout: timeoutMs,
      killSignal: 'SIGKILL',
    })
  ).stdout;

const toPids = (values) => [
  ...new Set(
    values.map(Number).filter((pid) => Number.isInteger(pid) && pid > 0),
  ),
];

// netstat's state column is localized; the unconnected foreign address is not.
const NETSTAT_UNCONNECTED_ADDRESSES = ['0.0.0.0:0', '[::]:0'];

const findPortHolderPids = async (port, { platform, execFile }) => {
  if (platform === 'win32') {
    const output = await execFile('netstat', ['-ano']);
    return toPids(
      output
        .split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/))
        .filter(
          ([protocol, localAddress, foreignAddress]) =>
            protocol === 'TCP' &&
            localAddress?.endsWith(`:${port}`) &&
            NETSTAT_UNCONNECTED_ADDRESSES.includes(foreignAddress),
        )
        .map((columns) => columns.at(-1)),
    );
  }
  const output = await execFile('lsof', [
    '-nP',
    `-iTCP:${port}`,
    '-sTCP:LISTEN',
    '-t',
  ]).catch((error) => {
    // lsof exits 1 when nothing listens on the port.
    if (error.code === 1) return '';
    throw error;
  });
  return toPids(output.split(/\s+/).filter(Boolean));
};

const findProcessName = async (pid, { platform, execFile }) => {
  if (platform === 'win32') {
    const output = await execFile('tasklist', [
      '/FI',
      `PID eq ${pid}`,
      '/FO',
      'CSV',
      '/NH',
    ]);
    return output.trim().split(',')[0].replace(/"/g, '');
  }
  const output = await execFile('ps', ['-p', String(pid), '-o', 'comm=']);
  return path.basename(output.trim());
};

const middlewareBinaryNames = (binaryPaths) =>
  Object.values(binaryPaths).flatMap((byArch) =>
    Object.values(byArch).map((binPath) => path.basename(binPath)),
  );

/** Kills `pid` with its children; a failure to kill the children is logged, and `pid` is killed anyway. */
const killTree = async (pid, { killProcesses, kill, logger }) => {
  await killProcesses(pid).catch((error) =>
    logger.electron(`Failed to kill children of ${pid}: ${error}`),
  );
  kill(pid, 'SIGKILL');
};

/** So a middleware left over from an earlier launch never blocks start-up. */
const freePort = async ({
  port,
  isPortAvailable,
  findPortHolderPids: findPids,
  findProcessName: findName,
  middlewareNames,
  killPid,
  sleep,
  logger,
  timeoutMs = 15000,
  intervalMs = 500,
}) => {
  const waitForPort = async (budgetMs) => {
    for (let waited = 0; waited < budgetMs; waited += intervalMs) {
      if (await isPortAvailable(port)) return true;
      await sleep(intervalMs);
    }
    return isPortAvailable(port);
  };

  if (await waitForPort(timeoutMs)) return;

  const pids = await findPids(port).catch((error) => {
    logger.electron(`Could not list processes on port ${port}: ${error}`);
    return [];
  });
  for (const pid of pids) {
    const name = await findName(pid).catch((error) => {
      logger.electron(
        `Could not name process ${pid} on port ${port}: ${error}`,
      );
      return null;
    });
    if (!middlewareNames.includes(name)) {
      logger.electron(
        `Port ${port} is held by process ${pid} (${name ?? 'unknown'}), not Pearl's middleware; leaving it`,
      );
      continue;
    }
    logger.electron(`Killing leftover middleware ${pid} on port ${port}`);
    await killPid(pid).catch((error) => {
      logger.electron(`Failed to kill process ${pid}: ${error}`);
    });
  }

  if (!(await waitForPort(timeoutMs))) {
    throw new Error(
      `Port ${port} is still in use (process ${pids.join(', ') || 'unknown'})`,
    );
  }
};

module.exports = {
  findAvailablePort,
  findPortHolderPids,
  findProcessName,
  freePort,
  isPortAvailable,
  killTree,
  middlewareBinaryNames,
  timedExecFile,
};
