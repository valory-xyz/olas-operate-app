const { sendLaunchConfig } = require('./launchConfig');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';

/** Pearl's origin when Next serves on `port`: the one its windows load and the daemon trusts. */
const pearlOriginFor = (port) => `http://localhost:${port}`;

/**
 * The daemon's command line. It carries no secret: the launch config goes
 * over stdin, so neither argv nor env ever holds the token.
 */
const daemonCommand = ({ isDev, binPath, port, home, keyPath, certPath, env }) => {
  const daemonArgs = [
    'daemon',
    `--port=${port}`,
    `--home=${home}`,
    `--ssl-keyfile=${keyPath}`,
    `--ssl-certfile=${certPath}`,
  ];
  return isDev
    ? { command: 'uv', args: ['run', 'operate', ...daemonArgs], options: undefined }
    : { command: binPath, args: daemonArgs, options: { env } };
};

/**
 * `ready` resolves once the daemon serves, and rejects if it cannot be
 * spawned, cannot bind its port, or exits first.
 * @returns {{ daemon: import('child_process').ChildProcess, ready: Promise<void> }}
 */
const spawnDaemon = ({ spawn, command, args, options, launchConfig, logger }) => {
  const daemon = spawn(command, args, options);
  const ready = new Promise((resolve, reject) => {
    daemon.on('error', (error) => {
      logger.electron(`Could not start the middleware (${error.code})`);
      reject(error);
    });
    daemon.on('exit', (code, signal) => {
      logger.electron(`Middleware exited (code ${code}, signal ${signal})`);
      reject(new Error(`Middleware exited with code ${code}`));
    });
    sendLaunchConfig(daemon, launchConfig, logger, reject);

    daemon.stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes(DAEMON_RUNNING)) resolve();
      if (output.includes(DAEMON_PORT_IN_USE)) {
        reject(new Error('Middleware port already in use'));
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
 * The Next port is picked before the daemon starts, which needs Pearl's
 * origin. Only a movable middleware port (dev) falls back to another port;
 * a fixed one (prod) is freed instead.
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
}) => {
  // A leftover middleware is stopped before any port is probed. A fixed
  // middleware port (prod) is also freed, killing a leftover that holds it.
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

  await startDaemon(chosen, pearlOriginFor(next));
  await startFrontend(chosen);
  return chosen;
};

module.exports = {
  daemonCommand,
  launchServices,
  pearlOriginFor,
  spawnDaemon,
};
