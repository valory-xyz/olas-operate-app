const { IPV6_LOOPBACK, IPV6_UNAVAILABLE_CODES } = require('../constants');
const { sendLaunchConfig } = require('./launchConfig');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';
/** Generous for start-up migrations; only a middleware that never serves reaches it. */
const DAEMON_START_TIMEOUT_MS = 5 * 60 * 1000;

/** Pearl's origin when Next serves on `port`: the one its windows load and the daemon trusts. */
const pearlOriginFor = (port) => `http://localhost:${port}`;
/** `localhost` resolves to both; Next holds each so no other process answers for Pearl's origin. */
const NEXT_LOOPBACK_HOSTS = { ipv4: '127.0.0.1', ipv6: IPV6_LOOPBACK };
/** Production binds the loopbacks; `next dev` binds the wildcard address. */
/** The wildcard address and both loopbacks: a server bound to one loopback is invisible to a wildcard probe on macOS. */
const LOCAL_PROBE_HOSTS = [undefined, ...Object.values(NEXT_LOOPBACK_HOSTS)];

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
 *   launchedDaemon: { track: (daemon: import('child_process').ChildProcess) => void },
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
  launchedDaemon,
  logger,
  startTimeoutMs = DAEMON_START_TIMEOUT_MS,
}) => {
  const daemon = spawn(command, args, options);
  launchedDaemon.track(daemon);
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
  { isPortAvailable, findAvailablePort, portRange, excludePorts = [], hosts },
) =>
  (await isPortAvailable(port, hosts))
    ? port
    : findAvailablePort({ ...portRange, excludePorts, hosts });

const LAUNCH_STEPS = [
  'isPortAvailable',
  'findAvailablePort',
  'stopBackend',
  'freeMiddlewarePort',
  'startDaemon',
  'startFrontend',
  'stopDaemon',
];

/**
 * Next's port is picked first because the daemon needs Pearl's origin.
 * @param {{
 *   ports: { operate: number, next: number },
 *   isMiddlewarePortMovable: boolean,
 *   isPortAvailable: (port: number, hosts?: Array<string | undefined>) => Promise<boolean>,
 *   findAvailablePort: (options: object) => Promise<number>,
 *   portRange: { startPort: number, endPort: number },
 *   stopBackend: () => Promise<void>,
 *   freeMiddlewarePort: () => Promise<void>,
 *   startDaemon: (ports: { operate: number, next: number }, allowedOrigin: string) => Promise<unknown>,
 *   startFrontend: (ports: { operate: number, next: number }) => Promise<unknown>,
 *   stopDaemon: () => Promise<void>,
 * }} steps
 */
const launchServices = async (steps) => {
  const missing = LAUNCH_STEPS.filter(
    (name) => typeof steps[name] !== 'function',
  );
  if (missing.length > 0) {
    throw new TypeError(`launchServices is missing ${missing.join(', ')}`);
  }
  const {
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
  } = steps;

  await stopBackend();
  if (!isMiddlewarePortMovable) await freeMiddlewarePort();

  const finder = {
    isPortAvailable,
    findAvailablePort,
    portRange,
    hosts: LOCAL_PROBE_HOSTS,
  };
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

const NEXT_DEV_READY = /\bReady in\b/;
/** First compiles can be slow; only a dev server that never gets ready reaches it. */
const DEV_SERVER_START_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Resolves once `next dev` reports it is listening; rejects if it fails or exits first,
 * or after `startTimeoutMs`.
 * @param {import('child_process').ChildProcess} devServer
 * @param {{ next: (message: string) => void }} logger
 */
const waitForDevServer = (
  devServer,
  logger,
  startTimeoutMs = DEV_SERVER_START_TIMEOUT_MS,
) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Next dev server did not start in time')),
      startTimeoutMs,
    );
    const settle = (settler) => (value) => {
      clearTimeout(timer);
      settler(value);
    };
    let recent = '';
    devServer.on('error', settle(reject));
    devServer.on('exit', (code) =>
      settle(reject)(new Error(`Next dev server exited with code ${code}`)),
    );
    devServer.stderr.on('data', (data) => logger.next(data.toString().trim()));
    devServer.stdout.on('data', (data) => {
      const text = data.toString();
      logger.next(text.trim());
      // The ready line can arrive split across chunks.
      const seen = recent + text;
      if (NEXT_DEV_READY.test(seen)) settle(resolve)();
      recent = seen.slice(-200);
    });
  });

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
 * Rejects, leaving nothing listening, unless the host merely lacks an IPv6 loopback.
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
    if (IPV6_UNAVAILABLE_CODES.includes(error.code)) {
      logger.electron(`No IPv6 loopback (${error.code}); serving on IPv4 only`);
      return [ipv4];
    }
    ipv4.close();
    throw error;
  }
};

/**
 * Keeps the handle when `stop()` fails, so quitting tries again.
 * @param {{ stopTree: (pid: number) => Promise<boolean>, tokenUses: { forgetOwnDaemon: () => void }, logger: { electron: (message: string) => void } }} deps
 */
const createLaunchedDaemon = ({ stopTree, tokenUses, logger }) => {
  /** @type {import('child_process').ChildProcess | null} */
  let child = null;
  const hasExited = () =>
    typeof child.exitCode === 'number' || typeof child.signalCode === 'string';
  return {
    /** @param {import('child_process').ChildProcess} daemon */
    track: (daemon) => {
      child = daemon;
    },
    get tracked() {
      return child !== null;
    },
    /** The daemon while it still runs: an exited daemon's pid may belong to another process. */
    get running() {
      return child && !hasExited() ? child : null;
    },
    stop: async () => {
      if (!child) return;
      if (!hasExited()) {
        logger.electron('Stopping the middleware after a failed launch');
        if (!(await stopTree(child.pid))) return;
      }
      child = null;
      tokenUses.forgetOwnDaemon();
    },
  };
};

module.exports = {
  createLaunchedDaemon,
  daemonCommand,
  launchServices,
  listen,
  listenOnLoopback,
  LOCAL_PROBE_HOSTS,
  pearlOriginFor,
  spawnDaemon,
  waitForDevServer,
};
