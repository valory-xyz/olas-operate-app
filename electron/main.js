require('dotenv').config();

const {
  configureSessionCertificates,
  stringifyJson,
  secureFetch,
} = require('./utils/certificate');
const {
  getConnectSettings,
  startConnectSession,
} = require('./utils/connect');

const {
  handleWeb3AuthWindowShow,
  handleWeb3AuthWindowClose,
  handleWeb3AuthSuccessLogin,
} = require('./windows/web3auth');

const {
  handleWeb3AuthSwapOwnerWindowShow,
  handleWeb3AuthSwapOwnerSuccess,
  handleWeb3AuthWindowSwapOwnerClose,
  handleWeb3AuthSwapOwnerFailure,
} = require('./windows/web3authSwapOwner');

const {
  handleTermsAndConditionsWindowShow,
} = require('./windows/termsAndConditions');
const { registerOnRampIpc } = require('./windows/onRamp');

const { nextLogger } = require('./logger');
const {
  createLaunchTokenUses,
} = require('./utils/launchConfig');
const {
  daemonCommand,
  launchServices,
  listen,
  pearlOriginFor,
  spawnDaemon,
} = require('./utils/launchSequence');
const { stopBackend: runStopSteps } = require('./utils/stopBackend');
const { secureMainWindow } = require('./windows/mainWindow');
const { registerAgentUiIpc } = require('./windows/agentUi');

const {
  app,
  BrowserWindow,
  Notification,
  ipcMain,
  shell,
  nativeImage,
  screen,
  powerSaveBlocker,
} = require('electron');

const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs');
const os = require('os');
const execFileAsync = promisify(execFile);
const next = require('next/dist/server/next');
const http = require('http');

const { setupDarwin, setupUbuntu, setupWindows, Env } = require('./install');

const iconPath = path.join(__dirname, 'assets/icons/512x512.png');
const appIcon = nativeImage.createFromPath(iconPath);

const {
  paths,
  isDev,
  NEXT_HOST,
  PORT_RANGE,
  PORT_LOOKUP_TIMEOUT_MS,
} = require('./constants');
const { killProcesses } = require('./processes');
const {
  isPortAvailable,
  findAvailablePort,
  findPortHolderPids,
  findProcessName,
  freePort,
  killTree,
  middlewareBinaryNames,
  timedExecFile,
} = require('./ports');
const { setupStoreIpc } = require('./store');
const { logger } = require('./logger');
const { PearlTray } = require('./components/PearlTray');
const {
  registerAutoUpdaterHandlers,
  verifyPendingInstall,
} = require('./autoUpdater');

const { pki } = require('node-forge');

// Register IPC handlers for logs
require('./features/logs');

// Validates environment variables required for Pearl
// kills the app/process if required environment variables are unavailable
// mostly RPC URLs and NODE_ENV
// TODO: only reintroduce once refactor completed
// validateEnv();

// Add devtools extension in Dev mode
if (isDev) {
  const {
    default: installExtension,
    REACT_DEVELOPER_TOOLS,
  } = require('electron-devtools-installer');
  app.whenReady().then(() => {
    installExtension([REACT_DEVELOPER_TOOLS], {
      loadExtensionOptions: { allowFileAccess: true },
      forceDownload: false,
    })
      .then(([react]) => console.log(`Added Extensions: ${react.name}`))
      .catch((e) =>
        console.log('An error occurred on loading extensions: ', e),
      );
  });
}

// Add context menu in development mode when enabled via environment variable
if (isDev && process.env.ENABLE_DEVELOPER_TOOLS_CONTEXT_MENU === 'true') {
  import('electron-context-menu')
    .then((contextMenuModule) => {
      const contextMenu = contextMenuModule.default;
      const disposeContextMenu = contextMenu({
        showInspectElement: true,
      });

      app.on('before-quit', () => {
        disposeContextMenu();
      });
    })
    .catch((error) => {
      console.error('Failed to load electron-context-menu:', error);
    });
}

// Attempt to acquire the single instance lock
const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  try {
    logger.electron('Could not obtain single instance lock. Quitting...');
  } catch (e) {
    console.error(e);
  } finally {
    app.exit();
  }
}

const platform = os.platform();

const binaryPaths = {
  darwin: {
    arm64: 'bins/middleware/pearl_arm64',
    x64: 'bins/middleware/pearl_x64',
  },
  win32: {
    x64: 'bins/middleware/pearl_win.exe',
  },
  linux: {
    arm64: 'bins/middleware/pearl_arm64',
    x64: 'bins/middleware/pearl_x64',
  },
};

let appConfig = {
  ports: {
    dev: {
      operate: 8000,
      next: 3000,
    },
    prod: {
      operate: 8765,
      next: 3000,
    },
  },
};

const activePorts = () => (isDev ? appConfig.ports.dev : appConfig.ports.prod);

const nextUrl = () => pearlOriginFor(activePorts().next);

const middlewarePort = () => activePorts().operate;

const backendUrl = () => `https://localhost:${middlewarePort()}`;

const launchTokenUses = createLaunchTokenUses({
  stop: (token) => stopBackend(token),
});

/** @type {Electron.BrowserWindow | null} */
let mainWindow = null;
/** @type {Electron.BrowserWindow | null} */
let splashWindow = null;

/** @type {Electron.Tray | null} */
let tray = null;

/** @type {import('electron-store') | null} */
let store = null;

// Tracks the active powerSaveBlocker ID; null when no blocker is active.
// Uses 'prevent-app-suspension' to prevent system/CPU sleep while allowing
// the display to dim — appropriate for long-running background agent work.
let wakeLockId = null;

// Used in production and development
let operateDaemon;
let operateDaemonPid;

/** The cert.pem written at this launch; requests that carry the token trust only it. */
let pinnedCertificatePem = null;

// Child processes for running next app are only used in development
// required for hot reloads and other dev features
let devNextApp;
let devNextAppPid;

// Next.js app instance for production
// requires http server wrap to work; assign port, receive requests, deliver responses
// @ts-ignore - Workaround for the missing type definitions
const nextApp = next({
  dev: false, // DO NOT SET TO TRUE
  dir: path.join(__dirname),
});

const getActiveWindow = () => splashWindow ?? mainWindow;

function showNotification(title, body) {
  new Notification({ title, body }).show();
}

function setAppAutostart(is_set) {
  logger.electron(`Set app autostart: ${is_set}`);
  app.setLoginItemSettings({ openAtLogin: is_set });
}

function handleAppSettings() {
  logger.electron('Handle app settings');
  let app_settings_file = `${paths.dotOperateDirectory}/app_settings.json`;
  try {
    if (!fs.existsSync(app_settings_file)) {
      logger.electron('Create app settings file');
      let obj = { app_auto_start: true };
      fs.writeFileSync(app_settings_file, JSON.stringify(obj));
    }
    let data = JSON.parse(fs.readFileSync(app_settings_file));
    logger.electron(`Loaded app settings file: ${JSON.stringify(data)}`);
    setAppAutostart(data.app_auto_start);
  } catch {
    logger.electron('Error loading settings');
  }
}

let isBeforeQuitting = false;
let appRealClose = false;

const stopBackend = (token) =>
  runStopSteps({
    backendUrl: backendUrl(),
    token,
    fetch: (url, options) =>
      secureFetch(url, { ...options, ca: pinnedCertificatePem ?? undefined }),
    readKillSecret: () =>
      fs
        .readFileSync(`${paths.dotOperateDirectory}/operate.kill`)
        .toString()
        .trim(),
    logger,
    stringify: stringifyJson,
  });

const runFile = timedExecFile(execFileAsync, PORT_LOOKUP_TIMEOUT_MS);

async function freeMiddlewarePort() {
  await freePort({
    port: middlewarePort(),
    isPortAvailable,
    findPortHolderPids: (port) =>
      findPortHolderPids(port, { platform, execFile: runFile }),
    findProcessName: (pid) =>
      findProcessName(pid, { platform, execFile: runFile }),
    middlewareNames: middlewareBinaryNames(binaryPaths),
    killPid: (pid) =>
      killTree(pid, {
        killProcesses,
        kill: (target, signal) => process.kill(target, signal),
        logger,
      }),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    logger,
  });
}

async function beforeQuit(event) {
  logger.electron(`[OTA] beforeQuit called (appRealClose=${appRealClose}, isBeforeQuitting=${isBeforeQuitting})`);
  if (typeof event.preventDefault === 'function' && !appRealClose) {
    event.preventDefault();
    logger.electron('onquit event.preventDefault');
  }

  if (isBeforeQuitting) return;
  isBeforeQuitting = true;

  // destroy all ui components for immediate feedback
  tray?.destroy();
  splashWindow?.destroy();
  mainWindow?.destroy();
  logger.electron('[OTA] Windows destroyed');

  logger.electron('Stop backend gracefully:');
  await launchTokenUses.stopOwn();

  if (operateDaemon || operateDaemonPid) {
    // clean-up via pid first
    // may have dangling subprocesses
    try {
      logger.electron('Killing backend server kill process');
      operateDaemonPid && (await killProcesses(operateDaemonPid));
    } catch (e) {
      logger.electron(
        `Couldn't kill daemon processes via pid: ${stringifyJson(e)}`,
      );
    }

    // attempt to kill the daemon process via kill
    // if the pid-based cleanup fails
    try {
      const dead = operateDaemon?.kill();
      if (!dead) {
        logger.electron('Daemon process still alive after kill');
      }
    } catch (e) {
      logger.electron(
        `Couldn't kill operate daemon process via kill: ${stringifyJson(e)}`,
      );
    }
  }

  if (devNextApp || devNextAppPid) {
    // attempt graceful kill first with next app
    try {
      const dead = devNextApp?.kill();
      if (!dead) {
        logger.electron('Dev NextApp process still alive after kill');
      }
    } catch (e) {
      logger.electron(
        `Couldn't kill devNextApp process via kill: ${stringifyJson(e)}`,
      );
    }

    // attempt to kill the dev next app process via pid
    try {
      devNextAppPid && (await killProcesses(devNextAppPid));
    } catch (e) {
      logger.electron(
        `Couldn't kill devNextApp processes via pid: ${stringifyJson(e)}`,
      );
    }
  }

  if (nextApp) {
    // attempt graceful close of prod next app
    await nextApp.close().catch((e) => {
      logger.electron(`Couldn't close NextApp gracefully: ${stringifyJson(e)}`);
    });
    // electron will kill next service on exit
  }
  appRealClose = true;
  app.quit();
}

const APP_WIDTH = 1320;
const APP_HEIGHT = 796;

/**
 * Margin (px) kept on each side of the window when the screen is smaller than
 * APP_WIDTH x APP_HEIGHT, so the window doesn't fill the entire display.
 * Has no effect on screens large enough to fit the default window size.
 */
const SCREEN_EDGE_MARGIN = 20;

/**
 * Returns window dimensions capped to the primary display's work area.
 * On screens smaller than the desired size the window is shrunk to fit
 * with a small margin around it, so content remains reachable via internal
 * scrolling instead of being clipped off-screen.
 *
 * @param {number} [desiredWidth=APP_WIDTH]
 * @param {number} [desiredHeight=APP_HEIGHT]
 */
const getWindowDimensions = (
  desiredWidth = APP_WIDTH,
  desiredHeight = APP_HEIGHT,
) => {
  const { width: screenWidth, height: screenHeight } =
    screen.getPrimaryDisplay().workAreaSize;
  return {
    width: Math.min(desiredWidth, screenWidth - SCREEN_EDGE_MARGIN * 2),
    height: Math.min(desiredHeight, screenHeight - SCREEN_EDGE_MARGIN * 2),
  };
};

/**
 * Creates the splash window
 */
const createSplashWindow = () => {
  const { width, height } = getWindowDimensions();
  /** @type {Electron.BrowserWindow} */
  splashWindow = new BrowserWindow({
    width,
    icon: appIcon,
    height,
    resizable: false,
    show: true,
    title: 'Pearl',
    frame: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload-splash.js'),
    },
  });
  splashWindow.loadURL('file://' + __dirname + '/resources/app-loading.html');
};

/**
 * Creates the main window
 */
const createMainWindow = async () => {
  if (mainWindow) return;
  const { width, height } = getWindowDimensions();
  mainWindow = new BrowserWindow({
    title: 'Pearl',
    icon: appIcon,
    resizable: false,
    draggable: true,
    frame: false,
    transparent: true,
    fullscreenable: false,
    maximizable: false,
    width,
    maxWidth: width,
    height,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.setMenuBarVisibility(true);

  secureMainWindow(
    mainWindow,
    launchTokenUses.mainWindow({
      pearlOrigin: nextUrl(),
      middlewareOrigin: backendUrl(),
    }),
  );
  registerAgentUiIpc(ipcMain, mainWindow);

  ipcMain.on('close-app', () => {
    mainWindow?.close();
  });

  ipcMain.on('minimize-app', () => {
    mainWindow?.minimize();
  });

  app.on('activate', () => {
    if (mainWindow?.isMinimized()) {
      mainWindow?.restore();
    } else {
      mainWindow?.show();
    }
  });

  ipcMain.on('show-notification', (_event, title, description) => {
    showNotification(title, description || undefined);
  });

  // if app (ie. mainWindow) is loaded, destroy splash window.
  ipcMain.on('is-app-loaded', (_event, isLoaded) => {
    if (isLoaded && splashWindow) {
      splashWindow.destroy();
      splashWindow = null;
    }
  });

  ipcMain.handle('app-version', () => app.getVersion());

  // OS details for the post-setup questionnaire. Read here rather than from the renderer's
  // user-agent, which reports no OS release at all under the reduced-UA direction.
  ipcMain.handle('os-info', () => ({
    type: os.type(),
    platform: os.platform(),
    arch: os.arch(),
    release: os.release(),
  }));

  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (isMainFrame) {
        mainWindow.webContents.reloadIgnoringCache();
        return;
      }

      // subframe failures are expected due to the nature of the app
      // (loading external content in iframes), but we don't want to reload
      // the entire window in those cases.
      logger.electron(
        `Subframe failed to load (${errorCode}): ${errorDescription} at ${validatedURL}`,
      );
    },
  );

  mainWindow.webContents.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', function (event) {
    if (appRealClose) return; // Allow close during OTA update or real quit
    event.preventDefault();
    mainWindow.hide();
  });

  try {
    logger.electron('Setting up store IPC');
    store = setupStoreIpc(ipcMain);
    verifyPendingInstall(store);
  } catch (e) {
    logger.electron(`Store IPC failed: ${stringifyJson(e)}`);
  }
  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  await mainWindow.loadURL(nextUrl());
};

// Create SSL certificate for the backend
function createAndLoadSslCertificate() {
  try {
    logger.electron('Creating SSL certificate...');

    const certDir = path.join(paths.dotOperateDirectory, 'ssl');
    if (!fs.existsSync(certDir)) {
      fs.mkdirSync(certDir, { recursive: true });
    }

    const keyPath = path.join(certDir, 'key.pem');
    const certPath = path.join(certDir, 'cert.pem');

    // Generate a key pair
    const keys = pki.rsa.generateKeyPair(2048);

    // Create a certificate
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01';
    cert.validity.notBefore = new Date();

    // Valid for 1 year
    cert.validity.notAfter = new Date(
      cert.validity.notBefore.getTime() + 365 * 24 * 60 * 60 * 1000,
    );

    const attrs = [
      { name: 'countryName', value: 'CH' },
      { name: 'stateOrProvinceName', value: 'Local' },
      { name: 'localityName', value: 'Local' },
      { name: 'organizationName', value: 'Valory AG' },
      { name: 'commonName', value: 'localhost' },
    ];

    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
    ]);

    // Sign the certificate
    cert.sign(keys.privateKey);

    // Convert to PEM format
    const privateKeyPem = pki.privateKeyToPem(keys.privateKey);
    const certificatePem = pki.certificateToPem(cert);

    // Write to files
    fs.writeFileSync(keyPath, privateKeyPem);
    fs.writeFileSync(certPath, certificatePem);
    pinnedCertificatePem = certificatePem;
    configureSessionCertificates(certificatePem);
    logger.electron(
      `SSL certificate created successfully at ${keyPath} and ${certPath}`,
    );

    return {
      keyPath,
      certPath,
    };
  } catch (error) {
    logger.electron('Failed to create SSL certificate:', error.message);
    throw error;
  }
}

function removeQuarantine(filePath) {
  try {
    const { execSync } = require('child_process');
    execSync(`xattr -p com.apple.quarantine "${filePath}"`, {
      stdio: 'ignore',
    });
    execSync(`xattr -d com.apple.quarantine "${filePath}"`);
    logger.electron(`Removed quarantine attribute from ${filePath}`);
  } catch (e) {
    logger.electron(
      `Failed to remove quarantine attribute from ${filePath}: ${e}`,
    );
  }
}

function bundledMiddleware() {
  const binPath = path.join(
    process.resourcesPath,
    binaryPaths[platform][process.arch.toString()],
  );
  if (platform === 'darwin') {
    removeQuarantine(binPath);
  }
  logger.electron(`middleware bin path: ${binPath}`);
  return { kind: 'bundled', binPath, env: Env };
}

async function launchDaemon(ports, allowedOrigin) {
  const { keyPath, certPath } = createAndLoadSslCertificate();

  const { daemon, ready } = spawnDaemon({
    spawn,
    ...daemonCommand({
      runner: isDev ? { kind: 'dev' } : bundledMiddleware(),
      port: ports.operate,
      home: isDev ? '.operate' : paths.dotOperateDirectory,
      keyPath,
      certPath,
    }),
    daemonLaunch: launchTokenUses.daemonLaunch(allowedOrigin),
    logger,
  });
  operateDaemon = daemon;
  operateDaemonPid = daemon.pid;
  return ready;
}

async function launchNextApp(port) {
  logger.electron('Launching Next App');

  logger.electron('Preparing Next App');
  await nextApp.prepare();

  logger.electron('Getting Next App Handler');
  const handle = nextApp.getRequestHandler();

  logger.electron('Creating Next App Server');
  const server = http.createServer((req, res) => {
    handle(req, res); // Handle requests using the Next.js request handler
  });

  logger.electron('Listening on Next App Server');
  await listen(server, port, NEXT_HOST);
  logger.next(`> Next server running on ${pearlOriginFor(port)}`);
}

/** Never throws: it runs while a failed launch is being reported. */
async function stopLaunchedDaemon() {
  const pid = operateDaemonPid;
  if (!pid) return;
  logger.electron('Stopping the middleware after a failed launch');
  try {
    await killTree(pid, {
      killProcesses,
      kill: (target, signal) => process.kill(target, signal),
      logger,
    });
  } catch (e) {
    logger.electron(`Could not stop the middleware: ${stringifyJson(e)}`);
  }
  operateDaemon = null;
  operateDaemonPid = null;
}

async function launchNextAppDev(ports) {
  await new Promise(function (resolve, reject) {
    process.env.NEXT_PUBLIC_BACKEND_PORT = ports.operate; // must set next env var to connect to backend
    devNextApp = spawn(
      'yarn',
      ['dev:frontend', '--port', ports.next],
      {
        shell: true,
        env: {
          ...process.env,
          NEXT_PUBLIC_BACKEND_PORT: ports.operate,
          NEXT_PUBLIC_PEARL_VERSION: app.getVersion(),
        },
      },
    );
    devNextAppPid = devNextApp.pid;
    devNextApp.on('error', reject);
    devNextApp.on('exit', (code) =>
      reject(new Error(`Next dev server exited with code ${code}`)),
    );
    devNextApp.stdout.on('data', (data) => {
      logger.next(data.toString().trim());
      resolve();
    });
  });
}

ipcMain.on('check', async function (event, _argument) {
  // Setup
  try {
    handleAppSettings();
    event.sender.send('response', 'Checking installation');

    if (platform === 'darwin') {
      await setupDarwin(event.sender);
    } else if (platform === 'win32') {
      await setupWindows(event.sender);
    } else {
      await setupUbuntu(event.sender);
    }

    const ports = activePorts();
    await launchServices({
      ports,
      isMiddlewarePortMovable: isDev,
      isPortAvailable,
      findAvailablePort,
      portRange: PORT_RANGE,
      stopBackend: launchTokenUses.stopLeftover,
      freeMiddlewarePort,
      startDaemon: async (chosen, allowedOrigin) => {
        // The windows, the token header and stopBackend read the ports from here.
        Object.assign(ports, chosen);
        event.sender.send(
          'response',
          isDev
            ? 'Starting Pearl Daemon In Development Mode'
            : 'Starting Pearl Daemon',
        );
        await launchDaemon(chosen, allowedOrigin);
      },
      startFrontend: async (chosen) => {
        event.sender.send(
          'response',
          isDev
            ? 'Starting Frontend Server In Development Mode'
            : 'Starting Frontend Server',
        );
        await (isDev ? launchNextAppDev(chosen) : launchNextApp(chosen.next));
      },
      stopDaemon: stopLaunchedDaemon,
    });

    event.sender.send('response', 'Launching App');
    createMainWindow();
    tray = new PearlTray(getActiveWindow);
  } catch (e) {
    logger.electron(e);
    new Notification({
      title: 'Error',
      body: e instanceof Error ? e.message : String(e),
    }).show();
    event.sender.send('response', e);
  }
});

// APP-SPECIFIC EVENTS
app.on('second-instance', () => {
  logger.electron('User attempted to open a second instance.');

  if (mainWindow) {
    logger.electron('Restoring primary main window.');
    mainWindow.show();
    return;
  }

  if (splashWindow) {
    logger.electron(
      'Restoring primary splash window as there is no main window.',
    );
    splashWindow.show();
    return;
  }
});

app.once('ready', async () => {
  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', async (event) => {
    await beforeQuit(event);
  });

  if (platform === 'darwin') {
    app.dock?.setIcon(
      path.join(__dirname, 'assets/icons/splash-robot-head-dock.png'),
    );
  }

  createSplashWindow();
});

// PROCESS SPECIFIC EVENTS (HANDLES NON-GRACEFUL TERMINATION)
process.on('uncaughtException', (error) => {
  logger.electron('Uncaught Exception:', error);
  // Clean up your child processes here
  beforeQuit({}).then(() => {
    process.exit(1); // Exit with a failure code
  });
});

['SIGINT', 'SIGTERM'].forEach((signal) => {
  process.on(signal, () => {
    logger.electron(`Received ${signal}. Cleaning up...`);
    beforeQuit({}).then(() => {
      process.exit(0);
    });
  });
});

// OPEN PATH
ipcMain.on('open-path', (_, filePath) => {
  shell.openPath(filePath);
});

registerAutoUpdaterHandlers({
  getMainWindow: () => mainWindow,
  setAppRealClose: (value) => {
    appRealClose = value;
  },
  getOperateDaemonPid: () => operateDaemonPid,
  killProcesses,
  getStore: () => store,
});

/**
 * Logs an event message to the logger.
 */
ipcMain.handle('log-event', (_event, message) => {
  logger.electron(message);
});

ipcMain.handle('next-log-error', (_event, error, errorInfo) => {
  nextLogger.error(error, errorInfo);
});

registerOnRampIpc(ipcMain, {
  getBaseUrl: nextUrl,
  getSize: () => getWindowDimensions(APP_WIDTH, 700),
});

/**
 * Web3Auth window handlers
 */
ipcMain.handle('web3auth-window-show', () =>
  handleWeb3AuthWindowShow(nextUrl()),
);
ipcMain.handle('web3auth-window-close', handleWeb3AuthWindowClose);
ipcMain.handle('web3auth-address-received', (_event, address) =>
  handleWeb3AuthSuccessLogin(mainWindow, address),
);

/**
 * Web3Auth swap owner window handlers
 */
ipcMain.handle('web3auth-swap-owner-window-show', (_event, params) =>
  handleWeb3AuthSwapOwnerWindowShow(nextUrl(), params),
);
ipcMain.handle(
  'web3auth-swap-owner-window-close',
  handleWeb3AuthWindowSwapOwnerClose,
);
ipcMain.handle('web3auth-swap-owner-success', (_event, result) =>
  handleWeb3AuthSwapOwnerSuccess(mainWindow, result),
);
ipcMain.handle('web3auth-swap-owner-failure', (_event, result) =>
  handleWeb3AuthSwapOwnerFailure(mainWindow, result),
);

/**
 * Terms window handlers
 */
ipcMain.handle('terms-window-show', (_event, hash) =>
  handleTermsAndConditionsWindowShow(hash),
);

/** Connect's local server, from the main process: it enables no CORS, so a renderer fetch is blocked. */
ipcMain.handle('connect-start-session', () =>
  startConnectSession({ log: (message) => logger.electron(message) }),
);

/** Connect's settings for the chat's popover; main process for the no-CORS reason above. */
ipcMain.handle('connect-get-settings', () =>
  getConnectSettings({ log: (message) => logger.electron(message) }),
);

/**
 * Wake lock handlers — prevent OS sleep while auto-run agents are active.
 */
ipcMain.handle('wake-lock-start', () => {
  // Release any existing blocker before starting a new one to prevent ID leaks
  if (wakeLockId !== null && powerSaveBlocker.isStarted(wakeLockId)) {
    powerSaveBlocker.stop(wakeLockId);
    logger.electron(`[wake-lock] released stale blocker id=${wakeLockId}`);
  }
  wakeLockId = powerSaveBlocker.start('prevent-app-suspension');
  logger.electron(
    `[wake-lock] started: id=${wakeLockId}, mode='prevent-app-suspension'`,
  );
});

ipcMain.handle('wake-lock-stop', () => {
  if (wakeLockId !== null && powerSaveBlocker.isStarted(wakeLockId)) {
    powerSaveBlocker.stop(wakeLockId);
    logger.electron(`[wake-lock] stopped: id=${wakeLockId}`);
  } else {
    logger.electron('[wake-lock] stop requested but no active blocker');
  }
  wakeLockId = null;
});
