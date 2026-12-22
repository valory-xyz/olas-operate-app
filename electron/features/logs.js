const { app, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const AdmZip = require('adm-zip');

const { logger } = require('../logger');
const { isMac, paths } = require('../constants');
const {
  listPreviousAgentLogs,
  previousAgentLogName,
} = require('../utils/agentLogs');
const {
  ExportFileError,
  REPORT_REASON,
  TOKEN_KIND,
  envKind,
  redactedMarker,
  sanitizeLogs,
} = require('../utils/sanitizers');

const FILE_SIZE_LIMITS = {
  FIVE_HUNDRED_KB: 500 * 1024,
  ONE_MB: 1024 * 1024,
  THREE_MB: 3 * 1024 * 1024,
};

const REDACTION_REPORT_FILE = 'redaction_report.txt';

/**
 * Env names whose non-user-provisioned values `debug_data.json` shows; every other value is redacted.
 * @type {ReadonlySet<string>}
 */
const SAFE_ENV_NAMES = new Set([
  'STAKING_CONTRACT_ADDRESS',
  'STAKING_TOKEN_CONTRACT_ADDRESS',
  'ACTIVITY_CHECKER_CONTRACT_ADDRESS',
  'STAKING_ACTIVITY_CHECKER_CONTRACT_ADDRESS',
  'MECH_ACTIVITY_CHECKER_CONTRACT',
  'MECH_CONTRACT_ADDRESS',
  'MECH_MARKETPLACE_CONFIG',
  'SAFE_CONTRACT_ADDRESSES',
  'SERVICE_ID',
  'ALLOWED_CHAINS',
  'TARGET_INVESTMENT_CHAINS',
  'USE_MECH_MARKETPLACE',
  'USE_MECH_FACILITATOR',
  'USE_MECH_ANALYTICS',
  'DISABLE_TRADING',
  'ENABLE_MULTI_BETS_FALLBACK',
  'MECH_TOOL',
  'MECH_REQUEST_PRICE',
  'SELECTED_STRATEGIES',
  'FUND_REQUIREMENTS',
  'MIN_SWAP_AMOUNT_THRESHOLD',
  'AIRDROP_STARTED',
]);

const USER_PROVISIONED = 'user';
const SERVICE_CONFIG_FILE = 'config.json';

/** @type {import('../utils/sanitizers').HeldValue[]} */
const heldForExports = [];

/** Redacts `token` from every log export this process makes. */
function holdLaunchTokenForExports(token) {
  heldForExports.push({ kind: TOKEN_KIND, value: token });
}

/**
 * Reads the tail (last N bytes) of a log file to reduce size.
 * Keeps the most recent log entries which are usually most relevant for debugging.
 * The first line of a cut tail is dropped, since it may start mid-line.
 */
function readLogFileTail(filePath, maxBytes) {
  try {
    const stats = fs.statSync(filePath);
    if (stats.size <= maxBytes) {
      return fs.readFileSync(filePath, 'utf-8');
    }

    // Reads only the last maxBytes of the file.
    const fileDescriptor = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(maxBytes);
    fs.readSync(fileDescriptor, buffer, 0, maxBytes, stats.size - maxBytes);
    fs.closeSync(fileDescriptor);

    const content = buffer.toString('utf-8');
    const firstNewline = content.indexOf('\n');
    const wholeLines =
      firstNewline === -1 ? '' : content.slice(firstNewline + 1);
    return `[File truncated - original size: ${(stats.size / 1024 / 1024).toFixed(2)}MB, showing last ${(maxBytes / 1024 / 1024).toFixed(2)}MB]\n${wholeLines}`;
  } catch (e) {
    logger.electron(
      `Could not read the tail of ${path.basename(filePath)}, reading it whole (${errorLabel(e)})`,
    );
    // Fallback to reading whole file.
    return fs.readFileSync(filePath, 'utf-8');
  }
}

/** The services the renderer sent; none while its services query is loading or has failed. */
function debugDataServices(debugData) {
  const services = debugData?.services?.services;
  return Array.isArray(services) ? services : [];
}

/** Read errors that mean there is no config: no such file, or a stray file where a service folder would be. */
const NO_CONFIG_CODES = new Set(['ENOENT', 'ENOTDIR']);

/** Names `name` in the report and logs its error by code or class name only. */
function reportUnreadable(report, name, e) {
  logger.electron(`Could not read ${name} for redaction: ${errorLabel(e)}`);
  report.push(`${name}: ${REPORT_REASON.UNREADABLE}`);
}

/**
 * Each service's `config.json`, so env values are held even when the renderer sent no services.
 * A config that cannot be read is named in `report`; if the renderer did not send that service either,
 * its logs go out with no env values of its own held, and the report says so.
 * @param {RedactionReportLine[]} report
 * @param {Set<string>} sentIds the `service_config_id`s the renderer sent
 */
function servicesOnDisk(report, sentIds) {
  let serviceDirNames;
  try {
    serviceDirNames = fs.readdirSync(paths.servicesDir).sort();
  } catch (e) {
    if (e?.code !== 'ENOENT') {
      reportUnreadable(report, path.basename(paths.servicesDir), e);
    }
    return [];
  }
  return serviceDirNames.flatMap((serviceDirName) => {
    const name = `${serviceDirName}/${SERVICE_CONFIG_FILE}`;
    try {
      return [
        JSON.parse(
          fs.readFileSync(path.join(paths.servicesDir, name), 'utf-8'),
        ),
      ];
    } catch (e) {
      if (!NO_CONFIG_CODES.has(e?.code)) {
        reportUnreadable(report, name, e);
        if (!sentIds.has(serviceDirName)) {
          report.push(`${serviceDirName}: ${REPORT_REASON.ENV_VALUES_NOT_HELD}`);
        }
      }
      return [];
    }
  });
}

function serviceEnvEntries(services) {
  return services.flatMap((service) =>
    Object.entries(service?.env_variables ?? {}),
  );
}

/**
 * The user-entered env values of `services`, held so they are redacted from every file.
 * @returns {import('../utils/sanitizers').HeldValue[]}
 */
function userEnvValues(services) {
  return serviceEnvEntries(services)
    .filter(
      ([, envVar]) =>
        envVar?.provision_type === USER_PROVISIONED &&
        typeof envVar.value === 'string',
    )
    .map(([name, envVar]) => ({
      kind: envKind(name),
      value: envVar.value,
      name,
    }));
}

/** Debug data with every env value redacted unless its name is safe and it is not user-provisioned. */
function withSafeEnvValuesOnly(debugData) {
  const cloned = JSON.parse(JSON.stringify(debugData));
  serviceEnvEntries(debugDataServices(cloned)).forEach(([name, envVar]) => {
    if (!envVar) return;
    if (
      !SAFE_ENV_NAMES.has(name) ||
      envVar.provision_type === USER_PROVISIONED
    ) {
      envVar.value = redactedMarker(envKind(name));
    }
  });
  return cloned;
}

/** @typedef {`${string}: ${import('../utils/sanitizers').ReportReason}`} RedactionReportLine */

/** An error's code or class name, never its message, which can quote content or a held value. */
const errorLabel = (e) => e?.code ?? e?.name ?? 'unknown';

const FRAMES_WITHHELD = '    (stack frames withheld)';

/** Stack frames without the message head; withheld when the head cannot be cut, as message lines could pass for frames. */
const stackFrames = (e) => {
  const stack = e?.stack;
  if (typeof stack !== 'string') return '';
  let head;
  try {
    head = String(e);
  } catch {
    return FRAMES_WITHHELD;
  }
  if (!stack.startsWith(head)) return FRAMES_WITHHELD;
  return stack
    .slice(head.length)
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n');
};

/**
 * Writes one file into the export via the redactor; any failure leaves it out and names it in `exportRun.report`.
 * @param {{ held: import('../utils/sanitizers').HeldValue[], report: RedactionReportLine[], unremoved: string[], forSupport: boolean }} exportRun
 * @param {{ name: string, filePath: string, sizeLimit?: number } | { name: string, data: string }} file
 */
function exportFile(exportRun, { name, filePath, data, sizeLimit }) {
  const { held, report, forSupport } = exportRun;
  try {
    if (filePath && forSupport && sizeLimit) {
      if (!fs.existsSync(filePath)) return;
      let tail;
      try {
        tail = readLogFileTail(filePath, sizeLimit);
      } catch (e) {
        throw new ExportFileError(REPORT_REASON.UNREADABLE, e);
      }
      sanitizeLogs({ name, data: tail, held });
    } else if (filePath) {
      sanitizeLogs({ name, filePath, held });
    } else {
      sanitizeLogs({ name, data, held });
    }
  } catch (e) {
    // A file that could not be written whole went through no complete redaction either.
    const error =
      e instanceof ExportFileError
        ? e
        : new ExportFileError(REPORT_REASON.REDACTION_FAILED, e);
    report.push(`${name}: ${error.reason}`);
    const frames = stackFrames(error.cause);
    logger.electron(
      `Left ${name} out of the log export: ${error.reason} (${errorLabel(error.cause)})\n${frames}`,
    );
    try {
      fs.rmSync(path.join(paths.osPearlTempDir, name), { force: true });
    } catch (removeError) {
      // Kept out of the zip by prepareLogsForDebug; it is already in the report.
      exportRun.unremoved.push(name);
      logger.electron(
        `Could not remove the partial ${name} (${errorLabel(removeError)})`,
      );
    }
  }
}

/** `ocb/` exists only where Connect ran OCB; other services export nothing. */
function exportOcbLogs(exportRun, { agentDir, serviceDirName }) {
  const ocbLogDir = path.join(agentDir, 'ocb');
  const ocbLogFilePath = path.join(ocbLogDir, 'ocb.log');
  try {
    if (fs.existsSync(ocbLogFilePath)) {
      exportFile(exportRun, {
        name: `${serviceDirName}_ocb.log`,
        filePath: ocbLogFilePath,
        sizeLimit: FILE_SIZE_LIMITS.ONE_MB,
      });
    }
  } catch (e) {
    logger.electron(
      `Failed to export the OCB log for ${serviceDirName} (${errorLabel(e)})\n${stackFrames(e)}`,
    );
  }

  if (exportRun.forSupport) return;
  const prevOcbLogFilePath = path.join(ocbLogDir, 'ocb.log.1');
  try {
    if (fs.existsSync(prevOcbLogFilePath)) {
      exportFile(exportRun, {
        name: `${serviceDirName}_ocb.1.log`,
        filePath: prevOcbLogFilePath,
      });
    }
  } catch (e) {
    logger.electron(
      `Failed to export the previous OCB log for ${serviceDirName} (${errorLabel(e)})\n${stackFrames(e)}`,
    );
  }
}

/** One service's agent, OCB and previous agent logs; throws when its folder cannot be read. */
function exportOneServiceLogs(exportRun, serviceDirName) {
  const servicePath = path.join(paths.servicesDir, serviceDirName);
  if (!fs.existsSync(servicePath)) return;
  if (!fs.statSync(servicePath).isDirectory()) return;

  const agentDir = path.join(servicePath, 'deployment', 'agent');
  const agentLogFilePath = path.join(agentDir, 'log.txt');
  if (fs.existsSync(agentLogFilePath)) {
    exportFile(exportRun, {
      name: `${serviceDirName}_agent.log`,
      filePath: agentLogFilePath,
      sizeLimit: FILE_SIZE_LIMITS.ONE_MB,
    });
  }

  exportOcbLogs(exportRun, { agentDir, serviceDirName });

  if (exportRun.forSupport) return;
  listPreviousAgentLogs(servicePath).forEach(({ generation, filePath }) =>
    exportFile(exportRun, {
      name: previousAgentLogName(serviceDirName, generation),
      filePath,
    }),
  );
}

/** Every service's logs; a service, or the services folder, that cannot be read is named in the report and the rest still export. */
function exportServiceLogs(exportRun) {
  const leaveOut = (name, e) => {
    exportRun.report.push(`${name}: ${REPORT_REASON.UNREADABLE}`);
    logger.electron(
      `Left ${name} out of the log export: ${REPORT_REASON.UNREADABLE} (${errorLabel(e)})`,
    );
  };
  let serviceDirNames;
  try {
    serviceDirNames = fs.readdirSync(paths.servicesDir);
  } catch (e) {
    if (e?.code !== 'ENOENT') leaveOut(path.basename(paths.servicesDir), e);
    return;
  }
  serviceDirNames.forEach((serviceDirName) => {
    try {
      exportOneServiceLogs(exportRun, serviceDirName);
    } catch (e) {
      leaveOut(serviceDirName, e);
    }
  });
}

/** Removes files, never folders, left in the export folder; throws when one cannot be removed. */
function removeLeftoverFilesKeepingFolders() {
  if (!fs.existsSync(paths.osPearlTempDir)) return;
  fs.readdirSync(paths.osPearlTempDir).forEach((file) => {
    const filePath = path.join(paths.osPearlTempDir, file);
    try {
      // unlinkSync, not rmSync: Node 24's rmSync refuses a link to a folder.
      if (!fs.lstatSync(filePath).isDirectory()) fs.unlinkSync(filePath);
    } catch (e) {
      if (e?.code === 'ENOENT') return;
      logger.electron(
        `Could not remove ${file} left by an earlier log export (${errorLabel(e)})`,
      );
      throw e;
    }
  });
}

function prepareLogsForDebug(data, forSupport = false) {
  removeLeftoverFilesKeepingFolders();
  /** @type {RedactionReportLine[]} */
  const report = [];
  const sentServices = debugDataServices(data.debugData);
  const sentIds = new Set(
    sentServices.map((service) => service?.service_config_id),
  );
  const exportRun = {
    held: [
      ...heldForExports,
      ...userEnvValues([...sentServices, ...servicesOnDisk(report, sentIds)]),
    ],
    report,
    unremoved: [],
    forSupport,
  };

  const cliLogFiles = fs
    .readdirSync(paths.dotOperateDirectory)
    .filter((file) => file.startsWith('cli') && file.endsWith('.log'));

  if (cliLogFiles.length >= 1) {
    if (forSupport) {
      // For support logs, only include the latest CLI log file
      const filesWithStats = cliLogFiles.map((file) => {
        const filePath = path.join(paths.dotOperateDirectory, file);
        const stats = fs.statSync(filePath);
        return { file, filePath, mtime: stats.mtime };
      });

      const latestFile = filesWithStats.sort((a, b) => b.mtime - a.mtime)[0];
      exportFile(exportRun, {
        name: latestFile.file,
        filePath: latestFile.filePath,
        sizeLimit: FILE_SIZE_LIMITS.THREE_MB,
      });
    } else {
      // For regular logs, include all CLI log files
      cliLogFiles.forEach((file) => {
        const filePath = path.join(paths.dotOperateDirectory, file);
        exportFile(exportRun, { name: file, filePath });
      });
    }
  }

  exportFile(exportRun, {
    name: 'next.log',
    filePath: paths.nextLogFile,
    sizeLimit: FILE_SIZE_LIMITS.FIVE_HUNDRED_KB,
  });
  exportFile(exportRun, {
    name: 'electron.log',
    filePath: paths.electronLogFile,
    sizeLimit: FILE_SIZE_LIMITS.ONE_MB,
  });

  // OS info
  const osInfo = `
      OS Type: ${os.type()}
      OS Platform: ${os.platform()}
      OS Arch: ${os.arch()}
      OS Release: ${os.release()}
      Total Memory: ${os.totalmem()}
      Free Memory: ${os.freemem()}
      Available Parallelism: ${os.availableParallelism()}
      CPUs: ${JSON.stringify(os.cpus())}
    `;
  exportFile(exportRun, { name: 'os_info.txt', data: osInfo });

  // Pearl store (backend-persisted, lives in .operate/pearl_store.json)
  if (data.store) {
    exportFile(exportRun, {
      name: 'pearl_store.json',
      data: JSON.stringify(data.store, null, 2),
    });
  }

  // Electron store (OS app-data, Electron-native keys only)
  if (data.electronStore) {
    exportFile(exportRun, {
      name: 'electron_store.json',
      data: JSON.stringify(data.electronStore, null, 2),
    });
  }

  // Other debug data: balances, addresses, etc.
  if (data.debugData) {
    exportFile(exportRun, {
      name: 'debug_data.json',
      data: JSON.stringify(withSafeEnvValuesOnly(data.debugData), null, 2),
    });
  }

  // Bridge logs
  try {
    const bridgeLogFilePath = path.join(paths.bridgeDirectory, 'bridge.json');
    if (fs.existsSync(bridgeLogFilePath)) {
      exportFile(exportRun, {
        name: 'bridge.json',
        filePath: bridgeLogFilePath,
      });
    }
  } catch (e) {
    logger.electron(`Could not export bridge.json (${errorLabel(e)})`);
  }

  // agent_runner.log wraps agent runner process even before agent started, so can check issues with executable start
  try {
    if (fs.existsSync(paths.agentRunnerLogFile)) {
      exportFile(exportRun, {
        name: 'agent_runner.log',
        filePath: paths.agentRunnerLogFile,
        sizeLimit: FILE_SIZE_LIMITS.THREE_MB,
      });
    }
  } catch (e) {
    logger.electron(`Could not export agent_runner.log (${errorLabel(e)})`);
  }

  // tm.log wraps tendermint logs
  try {
    if (fs.existsSync(paths.tmLogFile)) {
      exportFile(exportRun, {
        name: 'tm.log',
        filePath: paths.tmLogFile,
        sizeLimit: FILE_SIZE_LIMITS.THREE_MB,
      });
    }
  } catch (e) {
    logger.electron(`Could not export tm.log (${errorLabel(e)})`);
  }

  if (isMac) {
    [
      { name: 'ShipIt_stderr.log', filePath: paths.shipItStderrLogFile },
      { name: 'ShipIt_stdout.log', filePath: paths.shipItStdoutLogFile },
    ].forEach(({ name, filePath }) => {
      try {
        if (fs.existsSync(filePath)) {
          exportFile(exportRun, {
            name,
            filePath,
            sizeLimit: FILE_SIZE_LIMITS.FIVE_HUNDRED_KB,
          });
        }
      } catch (e) {
        logger.electron(`Could not export ${name} (${errorLabel(e)})`);
      }
    });
  }

  exportServiceLogs(exportRun);

  if (exportRun.report.length > 0) {
    // Not through exportFile: a report that cannot be written must fail the export, not vanish.
    sanitizeLogs({
      name: REDACTION_REPORT_FILE,
      data: `${[...new Set(exportRun.report)].join('\n')}\n`,
      held: exportRun.held,
    });
  }

  const leftOut = new Set(exportRun.unremoved);
  const zip = new AdmZip();
  fs.readdirSync(paths.osPearlTempDir).forEach((file) => {
    const filePath = path.join(paths.osPearlTempDir, file);
    if (leftOut.has(file)) return;
    if (!fs.existsSync(filePath)) return;
    if (fs.statSync(filePath).isDirectory()) return;

    zip.addLocalFile(filePath);
  });

  return zip;
}

function removeTemporaryLogFiles() {
  if (fs.existsSync(paths.osPearlTempDir)) {
    fs.rmSync(paths.osPearlTempDir, {
      recursive: true,
      force: true,
    });
  }
}

/** Removes the export folder; a failure is logged by its code, so the caller can still answer. */
function clearExportFolder() {
  try {
    removeTemporaryLogFiles();
  } catch (e) {
    logger.electron(`Could not clear the log export folder (${errorLabel(e)})`);
  }
}

function getPearlLogsFileName() {
  const timestamp = new Date(Date.now())
    .toISOString()
    .replaceAll(':', '-')
    .replaceAll('.', '-');
  return `pearl_logs_${timestamp}-${app.getVersion()}.zip`;
}

/** Builds the export zip, or logs why it could not and returns null. */
function prepareLogsOrNull(data, forSupport) {
  try {
    return prepareLogsForDebug(data, forSupport);
  } catch (e) {
    const cause = e?.cause ?? e;
    const frames = stackFrames(cause);
    logger.electron(`Log export failed (${errorLabel(cause)})\n${frames}`);
    clearExportFolder();
    return null;
  }
}

/**
 * Exports logs by creating a zip file containing sanitized logs and other relevant data.
 */
ipcMain.handle('save-logs', async (_, data) => {
  const zip = prepareLogsOrNull(data, false);
  if (!zip) return { success: false };

  let result = { success: false };
  try {
    const { filePath } = await dialog.showSaveDialog({
      title: 'Save Logs',
      defaultPath: path.join(os.homedir(), getPearlLogsFileName()),
      filters: [{ name: 'Zip Files', extensions: ['zip'] }],
    });
    if (filePath) {
      zip.writeZip(filePath);
      result = { success: true, dirPath: path.dirname(filePath) };
    }
  } catch (e) {
    logger.electron(
      `Could not save the log export (${errorLabel(e)})\n${stackFrames(e)}`,
    );
  }
  clearExportFolder();
  return result;
});

ipcMain.handle('save-logs-for-support', async (_, data) => {
  const zip = prepareLogsOrNull(data, true);
  if (!zip) return { success: false };
  try {
    const supportLogsDir = path.join(paths.osPearlTempDir, 'support-logs');
    fs.mkdirSync(supportLogsDir, { recursive: true });
    const fileName = getPearlLogsFileName();
    const filePath = path.join(supportLogsDir, fileName);
    zip.writeZip(filePath);
    return { success: true, filePath, fileName };
  } catch (e) {
    logger.electron(
      `Could not save the log export for support (${errorLabel(e)})\n${stackFrames(e)}`,
    );
    clearExportFolder();
    return { success: false };
  }
});

/**
 * Clean up Support logs after ticket submission
 */
ipcMain.handle('cleanup-support-logs', async () => {
  try {
    const supportLogsDir = path.join(paths.osPearlTempDir, 'support-logs');

    clearExportFolder();

    if (fs.existsSync(supportLogsDir)) {
      // Remove all files in the support-logs directory
      const files = fs.readdirSync(supportLogsDir);
      files.forEach((file) => {
        const filePath = path.join(supportLogsDir, file);
        try {
          fs.unlinkSync(filePath);
          logger.electron(`Cleaned up Support log file: ${file}`);
        } catch (error) {
          logger.electron(
            `Failed to delete Support log file ${file} (${errorLabel(error)})`,
          );
        }
      });

      // Remove the directory
      try {
        fs.rmSync(supportLogsDir, { recursive: true, force: true });
        logger.electron('Cleaned up Support logs directory');
      } catch (error) {
        logger.electron(
          `Could not remove Support logs directory (${errorLabel(error)})`,
        );
      }
    }

    return { success: true };
  } catch (error) {
    logger.electron(`Error cleaning up Support logs (${errorLabel(error)})`);
    return { success: false, error: errorLabel(error) };
  }
});

/**
 * Read file content
 */
ipcMain.handle('read-file', async (_, filePath) => {
  try {
    if (!fs.existsSync(filePath)) {
      return { success: false, error: 'File does not exist' };
    }

    const fileContent = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);
    const base64Content = fileContent.toString('base64');

    return {
      success: true,
      fileName,
      fileContent: `data:application/octet-stream;base64,${base64Content}`,
      mimeType: 'application/zip',
    };
  } catch (error) {
    logger.electron(`Error reading file (${errorLabel(error)})`);
    return { success: false };
  }
});

module.exports = {
  SAFE_ENV_NAMES,
  exportOcbLogs,
  holdLaunchTokenForExports,
  prepareLogsForDebug,
};
