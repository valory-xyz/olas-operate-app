const { sendLaunchConfig } = require('./launchConfig');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';
/** Generous for start-up migrations; only a middleware that never serves reaches it. */
const DAEMON_START_TIMEOUT_MS = 5 * 60 * 1000;

/** Pearl's origin when Next serves on `port`: the one its windows load and the daemon trusts. */
const pearlOriginFor = (port) => `http://localhost:${port}`;
/** `localhost` resolves to both; Next holds each so no other process answers for Pearl's origin. */
const NEXT_LOOPBACK_HOSTS = { ipv4: '127.0.0.1', ipv6: '::1' };
const IPV6_UNAVAILABLE = ['EADDRNOTAVAIL', 'EAFNOSUPPORT'];

/**
 * Carries no secret: the launch config, token included, goes over stdin.
 * @param {{ runner: { kind: 'dev' } | { kind: 'bundled', binPath: string, env: object }, port: number, home: string, keyPath: string, certPath: string }} options
 */
const daemonCommand = ({ runner, port, home, keyPath, certPath }) => {
  const daemonArgs = [
    'daemon',
    `--port=${port}`,
    `--home=${home}`,
    `--ssl-keyfile=${keyPath}`,
    `--ssl-certfile=${certPath}`,
  ];
  if (runner.kind === 'dev') {
    return {
      command: 'uv',
      args: ['run', 'operate', ...daemonArgs],
      options: undefined,
    };
  }
  if (!runner.binPath) throw new Error('No bundled middleware binary to run');
  return {
    command: runner.binPath,
    args: daemonArgs,
    options: { env: runner.env },
  };
};

/**
 * `ready` resolves once the daemon serves, after `daemonLaunch.markServing()`, and rejects on
 * any start-up failure or after `startTimeoutMs`.
 * @param {{
 *   daemonLaunch: { config: { token: string, allowed_origin: string }, markServing: () => void },
 *   startTimeoutMs?: number,
 * } & Record<string, any>} options
 * @returns {{ daemon: import('child_process').ChildProcess, ready: Promise<void> }}
 */
const spawnDaemon = ({
  spawn,
  command,
  args,
  options,
  daemonLaunch,
  logger,
  startTimeoutMs = DAEMON_START_TIMEOUT_MS,
}) => {
  const daemon = spawn(command, args, options);
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      logger.electron(`Middleware did not start within ${startTimeoutMs} ms`);
      reject(new Error('Middleware did not start in time'));
    }, startTimeoutMs);
    const succeed = () => {
      clearTimeout(timer);
      resolve();
    };
    const fail = (error) => {
      clearTimeout(timer);
      reject(error);
    };

    daemon.on('error', (error) => {
      logger.electron(`Could not start the middleware (${error.code})`);
      fail(error);
    });
    daemon.on('exit', (code, signal) => {
      logger.electron(`Middleware exited (code ${code}, signal ${signal})`);
      fail(new Error(`Middleware exited with code ${code}`));
    });
    sendLaunchConfig(daemon, daemonLaunch.config, logger, fail);

    daemon.stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes(DAEMON_RUNNING)) {
        daemonLaunch.markServing();
        succeed();
      }
      if (output.includes(DAEMON_PORT_IN_USE)) {
        fail(new Error('Middleware port already in use'));
      }
      logger.cli(output.trim());
    });
    daemon.stdout.on('data', (data) => {
      logger.cli(data.toString().trim());
    });
  });
  return { daemon, ready };
};

const pickPort = async (
  port,
  { isPortAvailable, findAvailablePort, portRange, excludePorts = [] },
) =>
  (await isPortAvailable(port))
    ? port
    : findAvailablePort({ ...portRange, excludePorts });

/**
 * Next's port is picked first because the daemon needs Pearl's origin.
 * @param {{
 *   ports: { operate: number, next: number },
 *   isMiddlewarePortMovable: boolean,
 *   isPortAvailable: (port: number) => Promise<boolean>,
 *   findAvailablePort: (options: object) => Promise<number>,
 *   portRange: { startPort: number, endPort: number },
 *   stopBackend: () => Promise<void>,
 *   freeMiddlewarePort: () => Promise<void>,
 *   startDaemon: (ports: { operate: number, next: number }, allowedOrigin: string) => Promise<unknown>,
 *   startFrontend: (ports: { operate: number, next: number }) => Promise<unknown>,
 *   stopDaemon: () => Promise<void>,
 * }} steps
 */
const launchServices = async ({
  ports,
  isMiddlewarePortMovable,
  isPortAvailable,
  findAvailablePort,
  portRange,
  stopBackend,
  freeMiddlewarePort,
  startDaemon,
  startFrontend,
  stopDaemon,
}) => {
  await stopBackend();
  if (!isMiddlewarePortMovable) await freeMiddlewarePort();

  const finder = { isPortAvailable, findAvailablePort, portRange };
  const operate = isMiddlewarePortMovable
    ? await pickPort(ports.operate, finder)
    : ports.operate;
  const next = await pickPort(ports.next, {
    ...finder,
    excludePorts: [operate],
  });
  const chosen = { operate, next };

  try {
    await startDaemon(chosen, pearlOriginFor(next));
    await startFrontend(chosen);
  } catch (error) {
    await stopDaemon();
    throw error;
  }
  return chosen;
};

/** Resolves once `server` listens on `host:port`, and rejects if it cannot. */
const listen = (server, port, host) =>
  new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });

/**
 * Serves on both loopback addresses of `port`, or on IPv4 alone where the host has no IPv6
 * loopback. Rejects, leaving nothing listening, if either address is taken.
 * @param {() => import('http').Server} createServer
 * @returns {Promise<import('http').Server[]>}
 */
const listenOnLoopback = async (createServer, port, logger) => {
  const ipv4 = createServer();
  await listen(ipv4, port, NEXT_LOOPBACK_HOSTS.ipv4);
  const ipv6 = createServer();
  try {
    await listen(ipv6, port, NEXT_LOOPBACK_HOSTS.ipv6);
    return [ipv4, ipv6];
  } catch (error) {
    if (IPV6_UNAVAILABLE.includes(error.code)) {
      logger.electron(`No IPv6 loopback (${error.code}); serving on IPv4 only`);
      return [ipv4];
    }
    ipv4.close();
    throw error;
  }
};

/**
 * Stops the process tree at `pid`; resolves to whether it is stopped, and never rejects.
 * @param {{ pid?: number, killTree: (pid: number) => Promise<void>, logger: { electron: (message: string) => void } }} options
 */
const stopProcessTree = async ({ pid, killTree, logger }) => {
  if (!pid) return true;
  try {
    await killTree(pid);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') return true;
    logger.electron(`Could not stop process ${pid}: ${error}`);
    return false;
  }
};

module.exports = {
  daemonCommand,
  launchServices,
  listen,
  listenOnLoopback,
  stopProcessTree,
  pearlOriginFor,
  spawnDaemon,
};
