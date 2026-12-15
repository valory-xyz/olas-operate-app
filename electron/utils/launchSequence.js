const { sendLaunchConfig } = require('./launchConfig');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';

/** Pearl's origin when Next serves on `port`: the one its windows load and the daemon trusts. */
const pearlOriginFor = (port) => `http://localhost:${port}`;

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
    return { command: 'uv', args: ['run', 'operate', ...daemonArgs], options: undefined };
  }
  if (!runner.binPath) throw new Error('No bundled middleware binary to run');
  return { command: runner.binPath, args: daemonArgs, options: { env: runner.env } };
};

/**
 * `ready` resolves once the daemon serves (after `onServing`), and rejects on any start-up failure.
 * @returns {{ daemon: import('child_process').ChildProcess, ready: Promise<void> }}
 */
const spawnDaemon = ({
  spawn,
  command,
  args,
  options,
  launchConfig,
  onServing = () => {},
  logger,
}) => {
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
      if (output.includes(DAEMON_RUNNING)) {
        onServing();
        resolve();
      }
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
