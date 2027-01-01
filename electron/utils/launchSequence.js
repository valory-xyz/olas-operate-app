const { IPV6_LOOPBACK, IPV6_UNAVAILABLE_CODES } = require('../constants');
const { sendLaunchConfig } = require('./launchConfig');
const { StartError, readStartFailure } = require('./startFailure');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';
/** How long a stopped daemon's last output may still take to arrive. */
const LAST_OUTPUT_WAIT_MS = 1000;

/** Pearl's origin when Next serves on `port`: the one its windows load and the daemon trusts. */
const pearlOriginFor = (port) => `http://localhost:${port}`;
/** `localhost` resolves to both; Next holds each so no other process answers for Pearl's origin. */
const NEXT_LOOPBACK_HOSTS = { ipv4: '127.0.0.1', ipv6: IPV6_LOOPBACK };
/**
 * The wildcard address (`next dev`'s) and both loopbacks (production's): a server bound to one
 * loopback is invisible to a wildcard probe on macOS.
 */
const LOCAL_PROBE_HOSTS = [undefined, ...Object.values(NEXT_LOOPBACK_HOSTS)];

/**
 * Carries no secret: the launch config, token included, goes over stdin.
 * @param {{ runner: { kind: 'dev', env: object } | { kind: 'bundled', binPath: string, env: object }, port: number, home: string, keyPath: string, certPath: string }} options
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
      options: { env: runner.env },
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
 * any start-up failure, with the one the daemon reported on stderr if it did.
 * @param {{
 *   daemonLaunch: { config: { token: string, allowed_origin: string }, markServing: () => void },
 *   launchedDaemon: { track: (daemon: import('child_process').ChildProcess) => void },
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
}) => {
  const daemon = spawn(command, args, options);
  launchedDaemon.track(daemon);
  const ready = new Promise((resolve, reject) => {
    let isSettled = false;
    let lastOutputTimer;
    // What stderr wrote after its last line break.
    let unfinishedLine = '';

    const settle = (settler) => (value) => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(lastOutputTimer);
      settler(value);
    };
    const succeed = settle(() => {
      daemonLaunch.markServing();
      resolve();
    });
    const fail = settle(reject);
    const failIfReported = (lines) => {
      const failure = lines.map(readStartFailure).find(Boolean);
      if (failure) {
        fail(new StartError(failure, `Middleware reported ${failure.code}`));
      }
    };
    /** Output can still arrive after `exit`, until `close`. */
    const failAfterLastOutput = (error) => {
      if (isSettled || lastOutputTimer) return;
      const finish = () => {
        failIfReported([unfinishedLine]);
        fail(error);
      };
      daemon.once('close', finish);
      lastOutputTimer = setTimeout(finish, LAST_OUTPUT_WAIT_MS);
    };

    daemon.on('error', (error) => {
      logger.electron(`Could not start the middleware (${error.code})`);
      fail(error);
    });
    daemon.on('exit', (code, signal) => {
      logger.electron(`Middleware exited (code ${code}, signal ${signal})`);
      failAfterLastOutput(new Error(`Middleware exited with code ${code}`));
    });
    sendLaunchConfig(daemon, daemonLaunch.config, logger, failAfterLastOutput);

    daemon.stderr.on('data', (data) => {
      const output = data.toString();
      logger.cli(output.trim());
      if (isSettled) return;
      const seen = unfinishedLine + output;
      const lines = seen.split(/\r?\n/);
      unfinishedLine = lines.pop();
      failIfReported(lines);
      if (seen.includes(DAEMON_PORT_IN_USE)) {
        fail(
          new StartError(
            { code: 'PORT_IN_USE' },
            'Middleware port already in use',
          ),
        );
      }
      if (seen.includes(DAEMON_RUNNING)) succeed();
    });
    daemon.stdout.on('data', (data) => {
      logger.cli(data.toString().trim());
    });
  });
  return { daemon, ready };
};

const pickPort = async (
  port,
  { isPortUsable, findAvailablePort, portRange, excludePorts = [], hosts },
) =>
  (await isPortUsable(port, hosts))
    ? port
    : findAvailablePort({ ...portRange, excludePorts, hosts });

const LAUNCH_STEPS = [
  'isPortUsable',
  'findAvailablePort',
  'stopBackend',
  'freeMiddlewarePort',
  'startDaemon',
  'startFrontend',
  'stopDaemon',
];

/**
 * Next's port is picked before the daemon starts, because the daemon needs Pearl's origin.
 * @param {{
 *   ports: { operate: number, next: number },
 *   isMiddlewarePortMovable: boolean,
 *   isPortUsable: (port: number, hosts?: Array<string | undefined>) => Promise<boolean>,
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
    isPortUsable,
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
    isPortUsable,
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
