const { sendLaunchConfig } = require('./launchConfig');

const DAEMON_RUNNING = 'Uvicorn running on';
const DAEMON_PORT_IN_USE = 'error while attempting to bind on address';

/**
 * `ready` resolves when the daemon serves or fails to bind, and rejects if it
 * cannot start or exits first.
 * @returns {{ daemon: import('child_process').ChildProcess, ready: Promise<{ running: boolean, error: string | null }> }}
 */
const spawnDaemon = ({ spawn, command, args, options, launchConfig, logger }) => {
  const daemon = spawn(command, args, options);
  const ready = new Promise((resolve, reject) => {
    daemon.on('error', (error) => {
      logger.electron(`Could not start the middleware (${error.code})`);
      reject(error);
    });
    sendLaunchConfig(daemon, launchConfig, logger, reject);

    daemon.stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes(DAEMON_RUNNING)) {
        resolve({ running: true, error: null });
      }
      if (output.includes(DAEMON_PORT_IN_USE)) {
        resolve({ running: false, error: 'Port already in use' });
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
 * origin. Only a movable middleware port (dev) falls back to another port.
 * @param {{
 *   ports: { operate: number, next: number },
 *   isMiddlewarePortMovable: boolean,
 *   isPortAvailable: (port: number) => Promise<boolean>,
 *   findAvailablePort: (options: object) => Promise<number>,
 *   portRange: { startPort: number, endPort: number },
 *   stopLeftoverBackend: () => Promise<void>,
 *   startDaemon: (ports: { operate: number, next: number }) => Promise<unknown>,
 *   startFrontend: (ports: { operate: number, next: number }) => Promise<unknown>,
 * }} steps
 */
const launchServices = async ({
  ports,
  isMiddlewarePortMovable,
  isPortAvailable,
  findAvailablePort,
  portRange,
  stopLeftoverBackend,
  startDaemon,
  startFrontend,
}) => {
  await stopLeftoverBackend();

  const finder = { isPortAvailable, findAvailablePort, portRange };
  const operate = isMiddlewarePortMovable
    ? await pickPort(ports.operate, finder)
    : ports.operate;
  const next = await pickPort(ports.next, {
    ...finder,
    excludePorts: [operate],
  });
  const chosen = { operate, next };

  await startDaemon(chosen);
  await startFrontend(chosen);
  return chosen;
};

module.exports = { spawnDaemon, launchServices };
