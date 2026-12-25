const fs = require('fs');
const path = require('path');
const { wordlists } = require('ethers');
const { escapeRegExp, sortedLastIndexBy } = require('lodash');

const { paths } = require('../constants');

const PRIVATE_KEY_KIND = 'private_key';
const PASSWORD_KIND = 'password';
const TOKEN_KIND = 'token';
const SEED_PHRASE_KIND = 'seed_phrase';
const UNPARSEABLE_KIND = 'unparseable';
const KEY_SECRET_KIND = 'key_secret';
const ENV_KIND_PREFIX = 'env:';
const MARKER_PREFIX = '[REDACTED:';
/** A marker the redactor writes; a held value inside one is part of that marker, not a fresh match. */
const KNOWN_MARKER = new RegExp(
  `${escapeRegExp(MARKER_PREFIX)}(?:${[
    PRIVATE_KEY_KIND,
    PASSWORD_KIND,
    TOKEN_KIND,
    KEY_SECRET_KIND,
    SEED_PHRASE_KIND,
    UNPARSEABLE_KIND,
  ]
    .map(escapeRegExp)
    .join('|')}|${escapeRegExp(ENV_KIND_PREFIX)}[A-Za-z0-9_]+)\\]`,
  'g',
);
/** One redaction marker; a value that is exactly one is already redacted. */
const MARKER = /^\[REDACTED:[^\]\n]*\]$/;
/** User env values shorter than this are redacted only after their own name. */
const MIN_ENV_VALUE_LENGTH = 8;
/** Shortest valid mnemonic; any longer run of BIP-39 words is redacted too. */
const MIN_SEED_PHRASE_WORDS = 12;
const BIP39_WORD_COUNT = 2048;

const REPORT_REASON = Object.freeze({
  UNREADABLE: 'unreadable',
  REDACTION_FAILED: 'redaction_failed',
  ENV_VALUES_NOT_HELD: 'env_values_not_held',
});
const REPORT_REASONS = new Set(Object.values(REPORT_REASON));
/** @typedef {typeof REPORT_REASON[keyof typeof REPORT_REASON]} ReportReason */

const NAME_CHARS = 'A-Za-z0-9_.\\-';
// The middleware's Python `\s`: JS `\s` lacks \x1c-\x1f and \x85 and adds \ufeff.
const SPACE_CHARS =
  '\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const SPACE = `[${SPACE_CHARS}]`;
const HEX64 = '(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])';
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const BARE_INTEGER = /^[0-9]+$/;
const WORD = /(?<![A-Za-z0-9_])[A-Za-z]+(?![A-Za-z0-9_])/g;
const GAP = new RegExp(`^${SPACE}+$`);
// A label may follow 64 hex it is glued to; `(?=[pk])` first, as that lookbehind is slow to try at every position of a hex run.
const KEY_LABEL_START = `(?=[pk])(?:(?<![${NAME_CHARS}])|(?<=[0-9a-fA-F]{64}))`;
const LABELLED_KEY = new RegExp(
  `(?<label>${KEY_LABEL_START}private_?key["']?${SPACE}*[:=]${SPACE}*["']?` +
    `|${KEY_LABEL_START}key${SPACE}*=${SPACE}*["']?` +
    `|["']key["']${SPACE}*:${SPACE}*["']?)${HEX64}`,
  'gi',
);
const BEARER = new RegExp(
  `(?<label>\\bBearer${SPACE}+)[A-Za-z0-9\\-._~+/]+=*`,
  'gi',
);
// Starts only at the start of a run: a `\b` start backtracks quadratically on `eyJ-eyJ-…`.
const JWT =
  /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
// Keyword in a lookahead: inside the name itself the pattern backtracks quadratically.
const SECRET_NAME = `(?=[${NAME_CHARS}]*?(?:password|secret|token|api_key))[${NAME_CHARS}]+`;

const redactedMarker = (kind) => `${MARKER_PREFIX}${kind}]`;

/** `value` with its backslashes and double quotes backslash-escaped, as JSON writes them. */
const jsonEscaped = (value) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const envKind = (name) => `${ENV_KIND_PREFIX}${name}`;

// Python's `str.isprintable` is false for these, so its `repr` escapes them (a space excepted).
const NON_PRINTABLE = /^[\p{C}\p{Z}]$/u;
const hexDigits = (code, width) => code.toString(16).padStart(width, '0');

/** `value` as Python's `repr` writes it inside its quotes, as the middleware logs a value in a dict or `{x!r}`. */
const pythonReprBody = (value) => {
  const quote = value.includes("'") && !value.includes('"') ? '"' : "'";
  const named = { '\\': '\\\\', '\t': '\\t', '\n': '\\n', '\r': '\\r', [quote]: `\\${quote}` };
  return Array.from(value, (char) => {
    if (named[char]) return named[char];
    if (char === ' ' || !NON_PRINTABLE.test(char)) return char;
    const code = char.codePointAt(0);
    if (code < 0x100) return `\\x${hexDigits(code, 2)}`;
    if (code < 0x10000) return `\\u${hexDigits(code, 4)}`;
    return `\\U${hexDigits(code, 8)}`;
  }).join('');
};

/** Longest first, so the joined alternation takes a whole escaped form before a shorter form inside it. */
const writtenForms = (value) =>
  [...new Set([value, jsonEscaped(value), pythonReprBody(value)])].sort(
    (a, b) => b.length - a.length || (a < b ? -1 : 1),
  );

/**
 * A quoted value ending at its own quote, read past backslash-escaped characters (as JSON writes
 * it) and raw; and one ending at either quote, so a label it would run over is still found. `[^\n]`, not `.`: JS `.` also stops at \r, U+2028 and U+2029, Python's does not.
 */
const QUOTED_READINGS = [
  `(?:\\\\[^\\n]|(?!\\k<q2>)[^\\\\\\n])*`,
  `(?:(?!\\k<q2>)[^\\n])*`,
  `[^"'\\n]*`,
];

/** `name=value`, `name: value` and `"name": "value"`, value optionally quoted, once per quoted reading. */
const namedValuePatterns = (name, flags) =>
  QUOTED_READINGS.map(
    (quoted) =>
      new RegExp(
        `(?<label>(?:(?<q1>["'])|(?<![${NAME_CHARS}]))${name}\\k<q1>${SPACE}*[:=]${SPACE}*)` +
          `(?:(?<q2>["'])(?<quoted>${quoted})\\k<q2>|(?<bare>[^${SPACE_CHARS}"',;&(){}\\[\\]]+))`,
        flags,
      ),
  );

const SECRET_NAMED_VALUES = namedValuePatterns(SECRET_NAME, 'gid');

/** Replaces the value of a named-value match, keeping its name and quotes. */
const replaceNamedValue = (match, groups, replacement) => {
  const value = groups.quoted ?? groups.bare;
  if (!value || MARKER.test(value)) {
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
      Array.from({ length: BIP39_WORD_COUNT }, (_, index) =>
        english.getWord(index),
      ),
    );
  }
  return bip39Words.has(word.toLowerCase());
};

/** @typedef {{ kind: string, value: string, name?: string }} HeldValue */

/** @param {HeldValue} held */
const heldRules = ({ kind, value, name }) => {
  if (typeof value !== 'string' || !value) return [];
  const isEnv = kind.startsWith(ENV_KIND_PREFIX);
  if (isEnv && ADDRESS.test(value)) return [];
  const replacement = redactedMarker(kind);
  if (kind === PRIVATE_KEY_KIND && new RegExp(`^${HEX64}$`).test(value)) {
    const digits = value.replace(/^0x/i, '');
    return [
      {
        pattern: new RegExp(
          `(?:0x)?${digits}`,
          'gi',
        ),
        replace: () => replacement,
      },
    ];
  }
  const written = writtenForms(value);
  if (!isEnv || value.length >= MIN_ENV_VALUE_LENGTH) {
    return [
      {
        pattern: new RegExp(written.map(escapeRegExp).join('|'), 'g'),
        replace: () => replacement,
      },
    ];
  }
  const envName = name ?? kind.slice(ENV_KIND_PREFIX.length);
  if (!envName) return [];
  return namedValuePatterns(escapeRegExp(envName), 'g').map((pattern) => ({
    pattern,
    named: true,
    replace: (match, ...args) => {
      const groups = args.at(-1);
      return written.includes(groups.quoted ?? groups.bare)
        ? replaceNamedValue(match, groups, replacement)
        : match;
    },
  }));
};

/** @param {HeldValue[]} held */
const sortedHeldRules = (held) =>
  [...held]
    .sort((a, b) => (b.value?.length ?? 0) - (a.value?.length ?? 0))
    .flatMap((heldValue) =>
      heldRules(heldValue).map((rule) => ({ ...rule, kind: heldValue.kind })),
    );

/**
 * Each match in `text` of the plain or the name-anchored held rules, earliest and longest first.
 * @param {HeldValue[]} held
 * @param {boolean} named
 * @returns {{ start: number, end: number, replaced: string, kind: string }[]}
 */
const heldMatches = (text, held, named) => {
  const markers = [...text.matchAll(KNOWN_MARKER)].map((match) => [
    match.index,
    match.index + match[0].length,
  ]);
  return sortedHeldRules(held)
    .filter((rule) => Boolean(rule.named) === named)
    .flatMap(({ pattern, replace, kind }) =>
      [...text.matchAll(pattern)].flatMap((match) => {
        if (insideMarker(match.index, match.index + match[0].length, markers)) {
          return [];
        }
        const args = [...match.slice(1), match.index, text];
        if (match.groups) args.push(match.groups);
        const replaced = replace(match[0], ...args);
        if (replaced === match[0]) return [];
        const start = match.index;
        return [{ start, end: start + match[0].length, replaced, kind }];
      }),
    )
    .sort((a, b) => a.start - b.start || b.end - a.end);
};

/**
 * Whether `start`..`end` lies within one of `markers`, which are in order and never overlap.
 * @param {[number, number][]} markers
 */
const insideMarker = (start, end, markers) => {
  const index = sortedLastIndexBy(markers, [start], ([markerStart]) => markerStart) - 1;
  return index >= 0 && end <= markers[index][1];
};

/**
 * `text` with each `{ start, end, replaced }` span, in order and not overlapping, replaced.
 * @param {{ start: number, end: number, replaced: string }[]} replacements
 */
const splice = (text, replacements) => {
  const parts = [];
  let copied = 0;
  replacements.forEach(({ start, end, replaced }) => {
    parts.push(text.slice(copied, start), replaced);
    copied = end;
  });
  parts.push(text.slice(copied));
  return parts.join('');
};

/**
 * @param {HeldValue[]} held
 * @returns {{ text: string, segments: { start: number, end: number, newStart: number, newEnd: number }[] }} `text` with plain held values replaced, and where each replacement went
 */
const spliceHeldValues = (text, held) => {
  const groups = [];
  heldMatches(text, held, false).forEach((match) => {
    const last = groups.at(-1);
    if (last && match.start < last.end) {
      last.end = Math.max(last.end, match.end);
      last.replaced = redactedMarker(last.kind);
    } else {
      groups.push({ ...match });
    }
  });
  const segments = [];
  let shift = 0;
  groups.forEach(({ start, end, replaced }) => {
    segments.push({
      start,
      end,
      newStart: start + shift,
      newEnd: start + shift + replaced.length,
    });
    shift += replaced.length - (end - start);
  });
  return { text: splice(text, groups), segments };
};

/** Maps a position in a spliced text back to the original; at or inside a replacement, to its original edge. */
const originalPosition = (position, segments, isEnd) => {
  const index =
    sortedLastIndexBy(segments, { newStart: position }, 'newStart') - 1;
  if (index < 0) return position;
  const { start, end, newStart, newEnd } = segments[index];
  if (position < newEnd) return isEnd && position > newStart ? end : start;
  return position - newEnd + end;
};

/**
 * Short values go second, on the plain output, so one glued to a long value is still found.
 * @param {HeldValue[]} held
 */
const redactHeldValues = (text, held) =>
  sortedHeldRules(held)
    .filter((rule) => rule.named)
    .reduce(
      (result, { pattern, replace }) => result.replace(pattern, replace),
      spliceHeldValues(text, held).text,
    );

/**
 * The spans of `text` that `redactHeldValues` replaces, a short value's with its name.
 * @param {HeldValue[]} held
 * @returns {[number, number][]}
 */
const heldSpans = (text, held) => {
  const plain = spliceHeldValues(text, held);
  return [
    ...plain.segments.map(({ start, end }) => [start, end]),
    ...heldMatches(plain.text, held, true).map(({ start, end }) => [
      originalPosition(start, plain.segments, false),
      originalPosition(end, plain.segments, true),
    ]),
  ];
};

/**
 * `spans` in order, with each run of overlapping spans as one.
 * @param {[number, number][]} spans
 * @returns {[number, number][]}
 */
const mergeOverlapping = (spans) => {
  const merged = [];
  [...spans]
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .forEach(([start, end]) => {
      const last = merged.at(-1);
      if (last && start < last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    });
  return merged;
};

/**
 * Grows each span over every held or label span it overlaps, then merges overlapping spans.
 * @param {[number, number][]} spans
 * @param {[number, number][]} covered
 */
const widen = (spans, covered) => {
  const groups = mergeOverlapping(covered);
  const merged = [];
  let first = 0;
  [...spans]
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .forEach(([spanStart, spanEnd]) => {
      let [start, end] = [spanStart, spanEnd];
      while (first < groups.length && groups[first][1] <= start) first += 1;
      for (let index = first; index < groups.length; index += 1) {
        if (groups[index][0] >= end) break;
        start = Math.min(start, groups[index][0]);
        end = Math.max(end, groups[index][1]);
      }
      const last = merged.at(-1);
      if (last && start <= last[1]) {
        last[0] = Math.min(last[0], start);
        last[1] = Math.max(last[1], end);
      } else {
        merged.push([start, end]);
      }
    });
  return merged;
};

/** Redacts a secret-shaped name's value; under a token name a bare integer is an id and a `0x` address a contract, and both are kept. */
const replaceSecretValue = (match, groups) => {
  const isTokenName = groups.label.toLowerCase().includes('token');
  const value = groups.quoted || groups.bare || '';
  if (
    isTokenName &&
    (BARE_INTEGER.test(groups.bare ?? '') || ADDRESS.test(value))
  ) {
    return match;
  }
  return replaceNamedValue(match, groups, redactedMarker(TOKEN_KIND));
};

/** The secret-name matches whose value is redacted, under either quoted reading. */
const secretValueMatches = (text) =>
  SECRET_NAMED_VALUES.flatMap((pattern) => [...text.matchAll(pattern)]).filter(
    (match) => replaceSecretValue(match[0], match.groups) !== match[0],
  );

/** Spans the private-key and secret-name rules will replace. */
const labelSpans = (text) =>
  [
    ...text.matchAll(LABELLED_KEY),
    ...secretValueMatches(text),
  ].map((match) => [match.index, match.index + match[0].length]);

/**
 * List words such as "seed phrase" before a mnemonic join its run, so a whole run is replaced, not only an exact-length one.
 * @param {HeldValue[]} held
 */
const redactSeedPhrases = (text, held) => {
  const spans = [];
  let run = [];
  const closeRun = () => {
    if (run.length >= MIN_SEED_PHRASE_WORDS) {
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

  if (spans.length === 0) return text;
  const marker = redactedMarker(SEED_PHRASE_KIND);
  const grown = widen(spans, [...heldSpans(text, held), ...labelSpans(text)]);
  return splice(
    text,
    grown.map(([start, end]) => ({ start, end, replaced: marker })),
  );
};

const keepLabel =
  (kind) =>
  (match, ...args) =>
    `${args.at(-1).label}${redactedMarker(kind)}`;

const redactPrivateKeys = (text) =>
  text.replace(LABELLED_KEY, keepLabel(PRIVATE_KEY_KIND));

/** Replaces the union of the value spans both quoted readings find. */
const redactSecretValues = (text) =>
  splice(
    text,
    mergeOverlapping(
      secretValueMatches(text).map(
        (match) => match.indices.groups[match.groups.q2 ? 'quoted' : 'bare'],
      ),
    ).map(([start, end]) => ({
      start,
      end,
      replaced: redactedMarker(TOKEN_KIND),
    })),
  );

const redactTokens = (text) =>
  redactSecretValues(
    text
      .replace(BEARER, keepLabel(TOKEN_KIND))
      .replace(JWT, redactedMarker(TOKEN_KIND)),
  );


/**
 * Every redaction rule, applied once in order.
 * @param {string} text
 * @param {HeldValue[]} held
 * @returns {string}
 */
const redactOnce = (text, held) =>
  redactTokens(
    // Phrases again: a held value or key glued to a phrase's edge word hid that word until its marker went in.
    redactSeedPhrases(
      redactPrivateKeys(
        redactHeldValues(redactSeedPhrases(text, held), held),
      ),
      held,
    ),
  );

/** Passes until the output stops changing; a replaced value can expose a secret written right after it. */
const MAX_PASSES = 4;

/**
 * The middleware's redaction rules, repeated until a pass changes nothing; described in the "Redaction (`operate/redaction.py`)" section of its CLAUDE.md.
 * @param {string} text
 * @param {HeldValue[]} held
 * @returns {string}
 */
const redact = (text, held) => {
  let current = text;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const next = redactOnce(current, held);
    if (next === current) break;
    current = next;
  }
  return current;
};

/** A file left out of an export, with the reason `redaction_report.txt` gives. */
class ExportFileError extends Error {
  /**
   * @param {ReportReason} reason
   * @param {unknown} [cause]
   */
  constructor(reason, cause) {
    if (!REPORT_REASONS.has(reason)) {
      throw new TypeError(`Not a redaction report reason: ${reason}`);
    }
    super(reason, { cause });
    this.name = 'ExportFileError';
    this.reason = reason;
  }
}

const replaceUsernames = (logs) => {
  // A username ends at the next separator, line break or quote (on Unix, any whitespace).
  // Sanitize Unix-style paths: /Users/username or /home/username
  const unixUsernameRegex = /\/(Users|home)\/([^/\\\s]+)/g;
  let sanitizedData = logs.replace(unixUsernameRegex, '/$1/*******');

  // Sanitize Windows-style paths (JSON strings)
  const windowsEscapedRegex = /([A-Za-z]:)\\\\Users\\\\([^\\\\\r\n"]+)/g;
  sanitizedData = sanitizedData.replace(
    windowsEscapedRegex,
    '$1\\\\Users\\\\*******',
  );

  // Windows single backslashes: C:\Users\username
  const windowsBackslashRegex = /([A-Za-z]:)\\Users\\([^\\\r\n"]+)/g;
  return sanitizedData.replace(windowsBackslashRegex, '$1\\Users\\*******');
};

/**
 * Writes a log file to `destPath` with usernames and secrets redacted.
 * @param {Object} options
 * @param {string} options.name - The name of the written file.
 * @param {string} [options.filePath] - The file to read the log data from.
 * @param {string} [options.data] - The log data to use when no file path is given.
 * @param {string} [options.destPath] - Where the redacted file is written.
 * @param {HeldValue[]} options.held - Values to redact.
 * @returns {string|null} - The path of the written file, or null if `filePath` does not exist.
 * @throws {TypeError} when `held` is not an array.
 * @throws {ExportFileError} when the file cannot be read or redacted; nothing is written then.
 * @throws {Error} the file system's error when the write fails; a partial file may be left for the caller to remove.
 */
function sanitizeLogs({
  name,
  filePath,
  data = '',
  destPath = paths.osPearlTempDir,
  held,
}) {
  if (!Array.isArray(held)) {
    throw new TypeError('sanitizeLogs needs the held values to redact');
  }
  if (filePath && !fs.existsSync(filePath)) return null;

  let logs;
  try {
    logs = filePath ? fs.readFileSync(filePath, 'utf-8') : data;
  } catch (e) {
    throw new ExportFileError(REPORT_REASON.UNREADABLE, e);
  }

  let sanitizedData;
  try {
    sanitizedData = replaceUsernames(redact(logs, held));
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
  ExportFileError,
  REPORT_REASON,
  TOKEN_KIND,
  envKind,
  redact,
  redactedMarker,
  sanitizeLogs,
};
