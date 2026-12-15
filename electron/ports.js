const net = require('net');
const path = require('path');
const {
  ERROR_ADDRESS_IN_USE,
  IPV6_LOOPBACK,
  IPV6_UNAVAILABLE_CODES,
  PORT_REFUSED_CODES,
} = require('./constants');

/** A host with no IPv6 loopback has nothing on it to collide with. */
const canListen = (port, host) =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (error) => {
      if (error.code === ERROR_ADDRESS_IN_USE) resolve(false);
      else if (
        host === IPV6_LOOPBACK &&
        IPV6_UNAVAILABLE_CODES.includes(error.code)
      )
        resolve(true);
      else reject(error);
    });
    server.listen(port, host, () => server.close(() => resolve(true)));
  });

/**
 * Whether `port` is free on every one of `hosts`; the default probes the wildcard address.
 * Rejects with the bind error when the OS refuses the port rather than finding it in use.
 * @param {number} port
 * @param {Array<string | undefined>} [hosts]
 */
const isPortAvailable = async (port, hosts = [undefined]) => {
  for (const host of hosts) {
    if (!(await canListen(port, host))) return false;
  }
  return true;
};

/**
 * Like `isPortAvailable`, but a port the OS refuses only rules out that port, so a search
 * can move on to the next one.
 * @param {number} port
 * @param {Array<string | undefined>} [hosts]
 * @param {{ electron: (message: string) => void }} [logger] told which port was refused
 */
const isPortUsable = async (port, hosts, logger) => {
  try {
    return await isPortAvailable(port, hosts);
  } catch (error) {
    if (!PORT_REFUSED_CODES.includes(error.code)) throw error;
    logger?.electron(`Port ${port} is refused (${error.code})`);
    return false;
  }
};

/**
 * @param {{ startPort: number, endPort: number, excludePorts?: number[], hosts?: Array<string | undefined> }} options
 */
const findAvailablePort = async ({
  startPort,
  endPort,
  excludePorts = [],
  hosts,
}) => {
  for (let port = startPort; port <= endPort; port++) {
    if (excludePorts.includes(port)) continue;
    if (await isPortUsable(port, hosts)) return port;
  }
  throw new Error(
    `Unable to find an available port between ${startPort} and ${endPort} excluding specified ports.`,
  );
};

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

const killTree = async (pid, { killProcesses, kill, logger }) => {
  await killProcesses(pid).catch((error) =>
    logger.electron(`Failed to kill children of ${pid}: ${error}`),
  );
  kill(pid, 'SIGKILL');
};

/**
 * Resolves to whether the tree at `pid` is stopped, and never rejects.
 * @param {number | undefined} pid
 * @param {{ killProcesses: (pid: number) => Promise<void>, kill: (pid: number, signal: string) => void, logger: { electron: (message: string) => void } }} deps
 */
const stopProcessTree = async (pid, deps) => {
  if (!pid) return true;
  try {
    await killTree(pid, deps);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') return true;
    deps.logger.electron(`Could not stop process ${pid}: ${error}`);
    return false;
  }
};

/**
 * So a middleware left over from an earlier launch never blocks start-up.
 * @param {{ port: number, hosts?: Array<string | undefined> } & Record<string, any>} options `hosts` as for `isPortAvailable`
 */
const freePort = async ({
  port,
  hosts = [undefined],
  isPortAvailable,
  findPortHolderPids: findPids,
  findProcessName: findName,
  middlewareNames,
  stopTree,
  sleep,
  logger,
  timeoutMs = 15000,
  intervalMs = 500,
}) => {
  // A refusal can come from the OS reserving the port, or from a leftover middleware
  // holding it exclusively: only the holder lookup below tells them apart.
  let refusal = null;
  const isFree = async () => {
    refusal = null;
    try {
      return await isPortAvailable(port, hosts);
    } catch (error) {
      if (!PORT_REFUSED_CODES.includes(error.code)) throw error;
      refusal = error;
      return false;
    }
  };
  const waitForPort = async (budgetMs, { untilRefused = false } = {}) => {
    for (let waited = 0; waited < budgetMs; waited += intervalMs) {
      if (await isFree()) return true;
      if (untilRefused && refusal) return false;
      await sleep(intervalMs);
    }
    return isFree();
  };

  if (await waitForPort(timeoutMs, { untilRefused: true })) return;

  let stoppedMiddleware = false;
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
    await stopTree(pid);
    stoppedMiddleware = true;
  }
  if (refusal && !stoppedMiddleware) throw refusal;

  if (!(await waitForPort(timeoutMs))) {
    if (refusal) throw refusal;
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
  isPortUsable,
  killTree,
  middlewareBinaryNames,
  stopProcessTree,
  timedExecFile,
};
