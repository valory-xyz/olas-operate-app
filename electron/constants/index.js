const os = require('os');
const path = require('path');
require('dotenv').config();

const PORT_RANGE = { startPort: 39152, endPort: 65535 };
const IPV6_LOOPBACK = '::1';
/** What binding `IPV6_LOOPBACK` fails with on a host that has none. */
const IPV6_UNAVAILABLE_CODES = ['EADDRNOTAVAIL', 'EAFNOSUPPORT'];
const ERROR_ADDRESS_IN_USE = 'EADDRINUSE';
/** Bind errors for a port the OS reserves or another process holds exclusively. */
const PORT_REFUSED_CODES = ['EACCES', 'EPERM'];
const DISK_FULL_ERROR_CODES = ['ENOSPC', 'EDQUOT'];

// OS specific constants
const isWindows = process.platform === 'win32';
const isMac = process.platform === 'darwin';
const isLinux = process.platform === 'linux';

// Environment specific constants
const isDev = process.env.NODE_ENV === 'development';
const isProd = !isDev;

// Paths
const dotOperateDirectory = isProd
  ? path.join(os.homedir(), '.operate')
  : path.join(process.cwd(), '.operate');

// Squirrel.Mac ShipIt logs; dir is build.js appId + ".ShipIt"
const shipItCacheDirectory = path.join(
  os.homedir(),
  'Library',
  'Caches',
  'xyz.valory.olas-operate-app.ShipIt',
);

const paths = {
  dotOperateDirectory,
  servicesDir: path.join(dotOperateDirectory, 'services'),
  venvDir: path.join(dotOperateDirectory, 'venv'),
  tempDir: path.join(dotOperateDirectory, 'temp'),
  appSettingsFile: path.join(dotOperateDirectory, 'app_settings.json'),
  versionFile: path.join(dotOperateDirectory, 'version.txt'),
  cliLogFile: path.join(dotOperateDirectory, 'cli.log'),
  electronLogFile: path.join(dotOperateDirectory, 'electron.log'),
  nextLogFile: path.join(dotOperateDirectory, 'next.log'),
  osPearlTempDir: path.join(os.tmpdir(), 'pearl'),
  bridgeDirectory: path.join(dotOperateDirectory, 'bridge'),
  agentRunnerLogFile: path.join(dotOperateDirectory, 'agent_runner.log'),
  tmLogFile: path.join(dotOperateDirectory, 'tm.log'),
  shipItStderrLogFile: path.join(shipItCacheDirectory, 'ShipIt_stderr.log'),
  shipItStdoutLogFile: path.join(shipItCacheDirectory, 'ShipIt_stdout.log'),
};

// Publish options
const publishOptions = {
  provider: 'github',
  owner: 'valory-xyz',
  repo: 'olas-operate-app',
  releaseType: 'draft',
  private: false,
};

// Local server hosted by a running agent (mirrors AGENT_SERVER_URL in the frontend)
const AGENT_SERVER_URL = 'http://127.0.0.1:8716';

/** Past this, a stalled Connect reads as unreachable rather than holding the popover. */
const CONNECT_SETTINGS_TIMEOUT_MS = 5000;

/** Must exceed Connect's wait for OCB's install, which a launch can include. */
const CONNECT_SESSION_TIMEOUT_MS = 300000;

/** A hung lookup (lsof on a stale mount, a stalled netstat) rejects instead of holding start-up. */
const PORT_LOOKUP_TIMEOUT_MS = 10000;

/** In-memory session partitions, one per kind of popup window. */
const POPUP_PARTITIONS = {
  ONRAMP: 'onramp',
  WEB3AUTH: 'web3auth',
  WEB3AUTH_SWAP_OWNER: 'web3auth-swap-owner',
  TERMS: 'terms',
};

/** The agent UI's session; it persists so its HTTP cache survives restarts. */
const AGENT_UI_PARTITION = 'persist:agent-ui';

module.exports = {
  PORT_RANGE,
  IPV6_LOOPBACK,
  IPV6_UNAVAILABLE_CODES,
  ERROR_ADDRESS_IN_USE,
  PORT_REFUSED_CODES,
  DISK_FULL_ERROR_CODES,
  isWindows,
  isMac,
  isLinux,
  isProd,
  isDev,
  publishOptions,
  paths,
  POPUP_PARTITIONS,
  AGENT_UI_PARTITION,
  AGENT_SERVER_URL,
  CONNECT_SETTINGS_TIMEOUT_MS,
  CONNECT_SESSION_TIMEOUT_MS,
  PORT_LOOKUP_TIMEOUT_MS,
};
