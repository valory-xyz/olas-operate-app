const fs = require('fs');
const path = require('path');
const { wordlists } = require('ethers');

const { paths } = require('../constants');

const PRIVATE_KEY_KIND = 'private_key';
const TOKEN_KIND = 'token';
const SEED_PHRASE_KIND = 'seed_phrase';
const ENV_KIND_PREFIX = 'env:';
const MARKER_PREFIX = '[REDACTED:';
/** User env values shorter than this are redacted only after their own name. */
const MIN_ENV_VALUE_LENGTH = 8;
const SEED_PHRASE_LENGTHS = new Set([12, 15, 18, 21, 24]);

const REPORT_REASON = {
  UNREADABLE: 'unreadable',
  REDACTION_FAILED: 'redaction_failed',
};

const NAME_CHARS = 'A-Za-z0-9_.\\-';
const HEX64 = '(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])';
const ADDRESS = /^(?:0x)?[0-9a-fA-F]{40}$/;
const WORD = /(?<![A-Za-z0-9_])[A-Za-z]+(?![A-Za-z0-9_])/g;
const GAP = /^\s+$/;
const LABELLED_KEY = new RegExp(
  `(?<label>(?<![${NAME_CHARS}])private_?key["']?\\s*[:=]\\s*["']?` +
    `|(?<![${NAME_CHARS}])key\\s*=\\s*["']?` +
    `|["']key["']\\s*:\\s*["']?)${HEX64}`,
  'gi',
);
const KEY_FILE = new RegExp(`^(?<lead>\\s*)${HEX64}(?<trail>\\s*)$`);
const BEARER = /(?<label>\bBearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const SECRET_NAME = `[${NAME_CHARS}]*(?:password|secret|token|api_key)[${NAME_CHARS}]*`;

const marker = (kind) => `${MARKER_PREFIX}${kind}]`;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `name=value`, `name: value` and `"name": "value"`, value optionally quoted. */
const namedValuePattern = (name, flags) =>
  new RegExp(
    `(?<label>(?<![${NAME_CHARS}])(?<q1>["']?)${name}\\k<q1>\\s*[:=]\\s*)` +
      `(?:(?<q2>["'])(?<quoted>[^"'\\n]*)\\k<q2>|(?<bare>[^\\s"',;&(){}\\[\\]]+))`,
    flags,
  );

const SECRET_NAMED_VALUE = namedValuePattern(SECRET_NAME, 'gi');

/** Replaces a named value, keeping its name and quotes; addresses and markers are kept. */
const replaceNamedValue = (match, groups, replacement) => {
  const value = groups.quoted ?? groups.bare;
  if (!value || value.startsWith(MARKER_PREFIX) || ADDRESS.test(value)) {
    return match;
  }
  const quote = groups.q2 ?? '';
  return `${groups.label}${quote}${replacement}${quote}`;
};

let bip39Words;
const isBip39Word = (word) => {
  if (!bip39Words) {
    const english = wordlists.en;
    bip39Words = new Set(
      Array.from({ length: 2048 }, (_, index) => english.getWord(index)),
    );
  }
  return bip39Words.has(word.toLowerCase());
};

/**
 * @typedef {{ kind: string, value: string, name?: string }} HeldValue
 * `kind` is `private_key`, `password`, `token`, `key_secret` or `env:<NAME>`.
 */

/** @param {HeldValue} held */
const heldRules = ({ kind, value, name }) => {
  if (typeof value !== 'string' || !value) return [];
  const isEnv = kind.startsWith(ENV_KIND_PREFIX);
  if (isEnv && ADDRESS.test(value)) return [];
  const replacement = marker(kind);
  if (kind === PRIVATE_KEY_KIND && new RegExp(`^${HEX64}$`).test(value)) {
    const digits = value.replace(/^0x/i, '');
    return [
      {
        pattern: new RegExp(
          `(?<![0-9a-fA-F])(?:0x)?${digits}(?![0-9a-fA-F])`,
          'gi',
        ),
        replace: () => replacement,
      },
    ];
  }
  if (!isEnv || value.length >= MIN_ENV_VALUE_LENGTH) {
    return [
      {
        pattern: new RegExp(escapeRegExp(value), 'g'),
        replace: () => replacement,
      },
    ];
  }
  const envName = name ?? kind.slice(ENV_KIND_PREFIX.length);
  if (!envName) return [];
  return [
    {
      pattern: namedValuePattern(escapeRegExp(envName), 'g'),
      replace: (match, ...args) => {
        const groups = args.at(-1);
        return (groups.quoted ?? groups.bare) === value
          ? replaceNamedValue(match, groups, replacement)
          : match;
      },
    },
  ];
};

/** @param {HeldValue[]} held */
const redactHeldValues = (text, held) =>
  [...held]
    .sort((a, b) => (b.value?.length ?? 0) - (a.value?.length ?? 0))
    .flatMap(heldRules)
    .reduce(
      (result, { pattern, replace }) => result.replace(pattern, replace),
      text,
    );

/** Replaces runs of whitespace-separated BIP-39 words of a valid mnemonic length. */
const redactSeedPhrases = (text) => {
  const spans = [];
  let run = [];
  const closeRun = () => {
    if (SEED_PHRASE_LENGTHS.has(run.length)) {
      const last = run.at(-1);
      spans.push([run[0].index, last.index + last[0].length]);
    }
    run = [];
  };

  for (const word of text.matchAll(WORD)) {
    if (!isBip39Word(word[0])) {
      closeRun();
      continue;
    }
    const previous = run.at(-1);
    if (
      previous &&
      !GAP.test(text.slice(previous.index + previous[0].length, word.index))
    ) {
      closeRun();
    }
    run.push(word);
  }
  closeRun();

  return spans
    .reverse()
    .reduce(
      (result, [start, end]) =>
        `${result.slice(0, start)}${marker(SEED_PHRASE_KIND)}${result.slice(end)}`,
      text,
    );
};

const keepLabel =
  (kind) =>
  (match, ...args) =>
    `${args.at(-1).label}${marker(kind)}`;

const redactPrivateKeys = (text) => {
  const keyFile = KEY_FILE.exec(text);
  if (keyFile) {
    return `${keyFile.groups.lead}${marker(PRIVATE_KEY_KIND)}${keyFile.groups.trail}`;
  }
  return text.replace(LABELLED_KEY, keepLabel(PRIVATE_KEY_KIND));
};

const redactTokens = (text) =>
  text
    .replace(BEARER, keepLabel(TOKEN_KIND))
    .replace(JWT, marker(TOKEN_KIND))
    .replace(SECRET_NAMED_VALUE, (match, ...args) =>
      replaceNamedValue(match, args.at(-1), marker(TOKEN_KIND)),
    );

/**
 * Applies the redaction rules shared with the middleware, in order: held values,
 * seed phrases, labelled private keys, tokens. Wallet addresses and unlabelled
 * 64-hex values are kept.
 * @param {string} text
 * @param {HeldValue[]} held
 * @returns {string}
 */
const redact = (text, held) =>
  redactTokens(
    redactPrivateKeys(redactSeedPhrases(redactHeldValues(text, held))),
  );

/** A file left out of an export, with the reason `redaction_report.txt` gives. */
class ExportFileError extends Error {
  constructor(reason, cause) {
    super(reason, { cause });
    this.reason = reason;
  }
}

const replaceUsernames = (logs) => {
  // Sanitize Unix-style paths: /Users/username or /home/username
  const unixUsernameRegex = /\/(Users|home)\/([^/\\]+)/g;
  let sanitizedData = logs.replace(unixUsernameRegex, '/$1/*******');

  // Sanitize Windows-style paths (JSON strings)
  const windowsEscapedRegex = /([A-Za-z]:)\\\\Users\\\\([^\\\\]+)/g;
  sanitizedData = sanitizedData.replace(
    windowsEscapedRegex,
    '$1\\\\Users\\\\*******',
  );

  // Windows single backslashes: C:\Users\username
  const windowsBackslashRegex = /([A-Za-z]:)\\Users\\([^\\]+)/g;
  return sanitizedData.replace(windowsBackslashRegex, '$1\\Users\\*******');
};

/**
 * Writes a log file to `destPath` with usernames and secrets redacted.
 * Reads `filePath` when given (returning null if it does not exist), else uses `data`.
 * @param {Object} options
 * @param {string} options.name - The name of the written file.
 * @param {string} [options.filePath] - The file to read the log data from.
 * @param {string} [options.data] - The log data to use when no file path is given.
 * @param {string} [options.destPath] - Where the redacted file is written.
 * @param {HeldValue[]} [options.held] - Exact values to redact wherever they appear.
 * @returns {string|null} - The path of the written file, or null if `filePath` does not exist.
 * @throws {ExportFileError} when the file cannot be read or redacted; nothing is written then.
 */
function sanitizeLogs({
  name,
  filePath,
  data = '',
  destPath = paths.osPearlTempDir,
  held = [],
}) {
  if (filePath && !fs.existsSync(filePath)) return null;

  let logs;
  try {
    logs = filePath ? fs.readFileSync(filePath, 'utf-8') : data;
  } catch (e) {
    throw new ExportFileError(REPORT_REASON.UNREADABLE, e);
  }

  let sanitizedData;
  try {
    sanitizedData = redact(replaceUsernames(logs), held);
  } catch (e) {
    throw new ExportFileError(REPORT_REASON.REDACTION_FAILED, e);
  }

  const sanitizedLogsFilePath = path.join(destPath, name);

  if (!fs.existsSync(destPath)) {
    fs.mkdirSync(destPath, { recursive: true });
  }

  fs.writeFileSync(sanitizedLogsFilePath, sanitizedData);

  return sanitizedLogsFilePath;
}

module.exports = {
  ENV_KIND_PREFIX,
  ExportFileError,
  REPORT_REASON,
  TOKEN_KIND,
  redact,
  redactedMarker: marker,
  sanitizeLogs,
};
