import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import type * as Sanitizers from '../../../electron/utils/sanitizers';
import fakes from './fixtures/redaction_fakes.json';

const mockTempDir = mkdtempSync(join(tmpdir(), 'pearl-redact-'));
jest.mock('../../../electron/constants', () => ({
  paths: { osPearlTempDir: mockTempDir },
}));

const { ExportFileError, redact, sanitizeLogs } = jest.requireActual<
  typeof Sanitizers
>('../../../electron/utils/sanitizers');

afterAll(() => rmSync(mockTempDir, { recursive: true, force: true }));

const REPO_ROOT = join(__dirname, '../../..');
const SEED_PHRASE_MARKER = '[REDACTED:seed_phrase]';
const PRIVATE_KEY_MARKER = '[REDACTED:private_key]';
const TOKEN_MARKER = '[REDACTED:token]';
const ELEVEN_SEED_WORDS = fakes.seedPhrase.split(' ').slice(0, 11).join(' ');

type Vectors = {
  held: Sanitizers.HeldValue[];
  cases: { name: string; input: string; expected: string }[];
};

/** The vectors file of the middleware installed by `uv sync`, i.e. the pinned release. */
const pinnedMiddlewareVectorsPath = () => {
  const libDir = join(REPO_ROOT, '.venv', 'lib');
  const pythonDir = existsSync(libDir)
    ? readdirSync(libDir).find((dir) => dir.startsWith('python'))
    : undefined;
  return pythonDir
    ? join(
        libDir,
        pythonDir,
        'site-packages',
        'operate',
        'data',
        'redaction_vectors.json',
      )
    : undefined;
};

describe('redact', () => {
  it.each([12, 15, 18, 21, 24])('redacts a %i-word seed phrase', (length) => {
    const words = `${fakes.seedPhrase} ${fakes.seedPhrase}`.split(' ');
    const phrase = words.slice(0, length).join(' ');
    expect(redact(`restored ${phrase}.`, [])).toBe(
      `restored ${SEED_PHRASE_MARKER}.`,
    );
  });

  it.each([
    [
      'its first word capitalised',
      (phrase: string) => phrase.replace(/^./, (c) => c.toUpperCase()),
    ],
    ['capitals', (phrase: string) => phrase.toUpperCase()],
  ])('redacts a seed phrase written with %s', (_, written) => {
    expect(redact(`restored ${written(fakes.seedPhrase)}.`, [])).toBe(
      `restored ${SEED_PHRASE_MARKER}.`,
    );
  });

  it.each([`${fakes.seedPhrase} zoo`, `seed phrase ${fakes.seedPhrase}`])(
    'redacts a longer run of BIP-39 words whole: %s',
    (text) => {
      expect(redact(text, [])).toBe(SEED_PHRASE_MARKER);
    },
  );

  it('redacts a seed phrase that holds a held env value as one of its words', () => {
    const held = [
      { kind: 'env:FAKE_WORD', value: 'umbrella', name: 'FAKE_WORD' },
    ];
    const phrase = fakes.seedPhrase.replace('wave', 'umbrella');
    expect(redact(`restored ${phrase}`, held)).toBe(
      `restored ${SEED_PHRASE_MARKER}`,
    );
  });

  it.each([
    ELEVEN_SEED_WORDS,
    fakes.seedPhrase.replace('sausage', 'sausages'),
    fakes.seedPhrase.replace('wave ', 'wave, '),
    'The agent could not reach the RPC, retrying in five seconds',
  ])('keeps text that is not a whole seed phrase: %s', (text) => {
    expect(redact(text, [])).toBe(text);
  });

  it('redacts a labelled private key and keeps tx hashes and addresses', () => {
    const line = `${fakes.labelledPrivateKey} tx ${fakes.txHash} safe ${fakes.address}`;
    expect(redact(line, [])).toBe(
      `private_key=${PRIVATE_KEY_MARKER} tx ${fakes.txHash} safe ${fakes.address}`,
    );
  });

  it('redacts bearer tokens, JWTs and values under secret names', () => {
    expect(
      redact(
        `Bearer abc.def ${fakes.jwt} {"api_key": "fake-api"} password=fake-pass`,
        [],
      ),
    ).toBe(
      `Bearer ${TOKEN_MARKER} ${TOKEN_MARKER} {"api_key": "${TOKEN_MARKER}"} password=${TOKEN_MARKER}`,
    );
  });

  it('keeps a bare integer only under a token name, and never a quoted one', () => {
    expect(redact('chain_data.token=42 {"token": 42}', [])).toBe(
      'chain_data.token=42 {"token": 42}',
    );
    expect(redact('{"token": "42"}', [])).toBe(`{"token": "${TOKEN_MARKER}"}`);
    expect(
      redact(
        'token_id=7 password=12345678 {"secret": 987654} TOKEN_ID=7 SECRET=7',
        [],
      ),
    ).toBe(
      `token_id=7 password=${TOKEN_MARKER} {"secret": ${TOKEN_MARKER}} TOKEN_ID=7 SECRET=${TOKEN_MARKER}`,
    );
    expect(redact('password=123abc token=4.2', [])).toBe(
      `password=${TOKEN_MARKER} token=${TOKEN_MARKER}`,
    );
  });

  it('starts a JWT only where no base64url character precedes it', () => {
    expect(redact(`GET /cb?code=${fakes.jwt}`, [])).toBe(
      `GET /cb?code=${TOKEN_MARKER}`,
    );
    expect(redact(`id-${fakes.jwt}`, [])).toBe(`id-${fakes.jwt}`);
  });

  it('matches a held value literally, regex characters included', () => {
    const held = [
      { kind: 'env:K', value: fakes.metaUserEnvValue, name: 'K' },
      { kind: 'env:A.B', value: 'k.1', name: 'A.B' },
    ];
    expect(redact(`x ${fakes.metaUserEnvValue} y`, held)).toBe(
      'x [REDACTED:env:K] y',
    );
    expect(redact('fakeXkey A.B=k.1 AXB=k.1 A.B=kX1', held)).toBe(
      'fakeXkey A.B=[REDACTED:env:A.B] AXB=k.1 A.B=kX1',
    );
  });

  it.each([
    `able-Xy9#pass ${fakes.seedPhrase}`,
    `${fakes.seedPhrase} able-Xy9#pass`,
    `${fakes.seedPhrase.split(' ').slice(0, 10).join(' ')} ocean tiger 77`,
    `${ELEVEN_SEED_WORDS} ocean=abc`,
    `${ELEVEN_SEED_WORDS} yellow-able ${ELEVEN_SEED_WORDS}`,
  ])('takes a held value a seed phrase touches whole: %s', (text) => {
    const held = [
      { kind: 'password', value: 'able-Xy9#pass' },
      { kind: 'password', value: 'yellow-able' },
      { kind: 'env:FAKE_EDGE', value: 'ocean tiger 77', name: 'FAKE_EDGE' },
      { kind: 'env:ocean', value: 'abc', name: 'ocean' },
    ];
    expect(redact(text, held)).toBe(SEED_PHRASE_MARKER);
    expect(redact('x able-Xy9#pass y', held)).toBe('x [REDACTED:password] y');
  });

  it('keeps held values a seed phrase does not touch, overlapping ones included', () => {
    const held = [
      { kind: 'password', value: 'fake-pass-0011' },
      { kind: 'password', value: 'pass-0011-tail' },
      { kind: 'env:USE_X402', value: 'true', name: 'USE_X402' },
    ];
    expect(
      redact(`a fake-pass-0011-tail b USE_X402=no1 ${fakes.seedPhrase}`, held),
    ).toBe(`a [REDACTED:password] b USE_X402=no1 ${SEED_PHRASE_MARKER}`);
  });

  it.each([
    [
      `${fakes.seedPhrase}${fakes.labelledPrivateKey.slice('private_key='.length)}`,
      `${SEED_PHRASE_MARKER}${PRIVATE_KEY_MARKER}`,
    ],
    [
      `hunter2pw${fakes.seedPhrase}`,
      `[REDACTED:password]${SEED_PHRASE_MARKER}`,
    ],
  ])(
    'redacts a seed phrase glued to a held value in one pass: %s',
    (text, expected) => {
      const held = [
        {
          kind: 'private_key',
          value: fakes.labelledPrivateKey.slice('private_key='.length),
        },
        { kind: 'password', value: 'hunter2pw' },
      ];
      expect(redact(text, held)).toBe(expected);
      expect(redact(expected, held)).toBe(expected);
    },
  );

  it.each([
    ['hunter2pwFOO=abc', '[REDACTED:password]FOO=[REDACTED:env:FOO]'],
    ['FOO=abchunter2pw', 'FOO=[REDACTED:env:FOO][REDACTED:password]'],
  ])(
    'redacts a short value glued to another held value in one pass: %s',
    (text, expected) => {
      const held = [
        { kind: 'password', value: 'hunter2pw' },
        { kind: 'env:FOO', value: 'abc', name: 'FOO' },
      ];
      expect(redact(text, held)).toBe(expected);
    },
  );

  /** Redaction time grows with the input's size, not its square. */
  const growsLinearly = (
    build: (n: number) => string,
    size: number,
    held: Sanitizers.HeldValue[] = [],
  ) => {
    // Best of several runs, after a warm-up, so JIT and GC pauses do not count.
    const best = (text: string) => {
      redact(text, held);
      return Math.min(
        ...[0, 1, 2, 3, 4].map(() => {
          const start = performance.now();
          redact(text, held);
          return performance.now() - start;
        }),
      );
    };
    const small = best(build(size));
    return best(build(8 * size)) < 20 * small;
  };

  it('stays linear over a long line of phrases', () => {
    expect(growsLinearly((n) => `${fakes.seedPhrase}, `.repeat(n), 6000)).toBe(
      true,
    );
  });

  it('stays linear with phrases among many held matches', () => {
    expect(
      growsLinearly((n) => `${fakes.seedPhrase} q, FOO=abc, `.repeat(n), 4000, [
        { kind: 'password', value: 'q' },
        { kind: 'env:FOO', value: 'abc', name: 'FOO' },
      ]),
    ).toBe(true);
  });

  it.each([
    `${'abandon '.repeat(11)}key=${fakes.labelledKeyHex}`,
    `${'abandon '.repeat(11)}secret token: ${fakes.secretTokenValue}`,
  ])('takes a labelled value a seed phrase overlaps: %s', (text) => {
    expect(redact(text, [])).toBe(SEED_PHRASE_MARKER);
  });

  it('redacts a quoted secret value whole past an escaped quote', () => {
    expect(redact('{"password":"abc\\"defgh"}', [])).toBe(
      `{"password":"${TOKEN_MARKER}"}`,
    );
  });

  it.each([
    ['password="abc\\"', `password="${TOKEN_MARKER}"`],
    [
      'password="abc\\", token="secretvalue123"',
      `password="${TOKEN_MARKER}"${TOKEN_MARKER}"`,
    ],
    [`{'password': "pa'ss123"}`, `{'password': "${TOKEN_MARKER}"}`],
    [`{'api_key': 'ab"cd1234'}`, `{'api_key': '${TOKEN_MARKER}'}`],
    ['token="ab\\\u2029cdef"', `token="${TOKEN_MARKER}"`],
    [
      `password="abc', "api_key": 'sk-live-123'`,
      `password="${TOKEN_MARKER}"api_key": '${TOKEN_MARKER}'`,
    ],
  ])(
    'redacts a quoted value with a trailing backslash or the other quote: %s',
    (text, expected) => {
      expect(redact(text, [])).toBe(expected);
    },
  );

  it('redacts a secret value that only starts with a held value whole', () => {
    expect(
      redact('password="hunter2xyzSUFFIX9"', [
        { kind: 'password', value: 'hunter2xyz' },
      ]),
    ).toBe(`password="${TOKEN_MARKER}"`);
  });

  it('redacts held values as JSON writes them', () => {
    const held = [
      { kind: 'password', value: 'fake"quote\\pw' },
      { kind: 'env:QUOTED', value: 'a"b', name: 'QUOTED' },
    ];
    expect(redact('{"v": "fake\\"quote\\\\pw", "QUOTED": "a\\"b"}', held)).toBe(
      '{"v": "[REDACTED:password]", "QUOTED": "[REDACTED:env:QUOTED]"}',
    );
  });

  it('redacts a quoted secret name glued to a value in one pass', () => {
    expect(redact("password=hunter2'token': abc", [])).toBe(
      "password=[REDACTED:token]'token': [REDACTED:token]",
    );
  });

  it('keeps a token id a seed phrase ends next to', () => {
    expect(redact(`${'abandon '.repeat(11)}token=42`, [])).toBe(
      `${SEED_PHRASE_MARKER}=42`,
    );
  });

  it('redacts a short value glued to a long one after a BIP-39-word name', () => {
    const held = [
      { kind: 'env:ABOUT', value: 'xyz', name: 'ABOUT' },
      { kind: 'env:LONGV', value: fakes.longHeldValue, name: 'LONGV' },
    ];
    expect(
      redact(`${'abandon '.repeat(11)}ABOUT=xyz${fakes.longHeldValue}`, held),
    ).toBe(`${SEED_PHRASE_MARKER}[REDACTED:env:LONGV]`);
  });

  it('keeps a held short integer redacted after its own name', () => {
    const held = [{ kind: 'env:MAX_BETS', value: '7', name: 'MAX_BETS' }];
    expect(redact('MAX_BETS=7 chain_data.token=7', held)).toBe(
      'MAX_BETS=[REDACTED:env:MAX_BETS] chain_data.token=7',
    );
  });

  it.each([
    `${ELEVEN_SEED_WORDS} ${fakes.longHeldValue}`,
    `${ELEVEN_SEED_WORDS} ${fakes.jwt}`,
    Array(12).fill(TOKEN_MARKER).join(' '),
    `restored ${fakes.seedPhrase} with ${fakes.longHeldValue}`,
  ])('changes nothing more when redacting twice: %s', (text) => {
    const held = [{ kind: 'env:FAKE_LONG', value: fakes.longHeldValue }];
    const once = redact(text, held);
    expect(redact(once, held)).toBe(once);
  });

  it('redacts a held value wherever it appears', () => {
    const held = [{ kind: 'token', value: fakes.launchToken }];
    expect(redact(`header ${fakes.launchToken}`, held)).toBe(
      `header ${TOKEN_MARKER}`,
    );
  });

  it('redacts a short user env value only after its own name', () => {
    const held = [
      {
        kind: 'env:USE_X402',
        value: fakes.shortUserEnvValue,
        name: 'USE_X402',
      },
    ];
    expect(redact('USE_X402=true, {"USE_X402": "true"}, ok: true', held)).toBe(
      'USE_X402=[REDACTED:env:USE_X402], {"USE_X402": "[REDACTED:env:USE_X402]"}, ok: true',
    );
  });

  it.each([
    ['seven77', false],
    ['eight888', true],
  ])(
    'redacts a user env value of %s anywhere only from 8 characters (%s)',
    (value, anywhere) => {
      const held = [{ kind: 'env:MODE', value, name: 'MODE' }];
      expect(redact(`x ${value}`, held)).toBe(
        anywhere ? 'x [REDACTED:env:MODE]' : `x ${value}`,
      );
      expect(redact(`MODE=${value}`, held)).toBe('MODE=[REDACTED:env:MODE]');
    },
  );

  it.each([
    ['Bearer\x1cfake01', `Bearer\x1c${TOKEN_MARKER}`],
    ['api_key=abc\ufefffake02', `api_key=${TOKEN_MARKER}`],
    [fakes.seedPhrase.replaceAll(' ', '\x1c'), SEED_PHRASE_MARKER],
  ])('treats whitespace as the middleware does: %j', (text, expected) => {
    expect(redact(text, [])).toBe(expected);
  });

  it('keeps a user env value that is an address', () => {
    const held = [{ kind: 'env:PRIORITY_MECH_ADDRESS', value: fakes.address }];
    expect(redact(`mech ${fakes.address}`, held)).toBe(`mech ${fakes.address}`);
  });

  const KEY_HEX = fakes.labelledPrivateKey.split('=0x')[1];

  it.each([
    ['before', (key: string) => `ab${key}`, `ab${PRIVATE_KEY_MARKER}`],
    ['after', (key: string) => `${key}ab`, `${PRIVATE_KEY_MARKER}ab`],
  ])('redacts a held key with hex right %s it', (_, glued, expected) => {
    const key = `0x${KEY_HEX}`;
    expect(redact(glued(key), [{ kind: 'private_key', value: key }])).toBe(
      expected,
    );
  });

  it.each([
    [
      'a tab and a line separator',
      'fake\tpw\u2028-0001',
      "'fake\\tpw\\u2028-0001'",
    ],
    ['a no-break space', 'a\u00a0b-pw-0001', "'a\\xa0b-pw-0001'"],
    ['a delete character', 'a\u007fb-pw-0001', "'a\\x7fb-pw-0001'"],
    ['a carriage return', 'a\rb-pw-0001', "'a\\rb-pw-0001'"],
    ['a newline', 'a\nb-pw-0001', "'a\\nb-pw-0001'"],
    ['a backslash', 'a\\b-pw-0001', "'a\\\\b-pw-0001'"],
    [
      'an astral format character',
      'a\u{e0001}b-pw-0001',
      "'a\\U000e0001b-pw-0001'",
    ],
  ])(
    "redacts a held value with %s as Python's repr writes it",
    (_, value, written) => {
      expect(redact(`pw ${written}`, [{ kind: 'password', value }])).toBe(
        "pw '[REDACTED:password]'",
      );
    },
  );

  it("redacts a short env value after its name as Python's repr writes it", () => {
    const held = [{ kind: 'env:FOO', value: 'a\tb', name: 'FOO' }];
    expect(redact("{'FOO': 'a\\tb'}", held)).toBe(
      "{'FOO': '[REDACTED:env:FOO]'}",
    );
  });

  it.each([
    ['ends at its closing bracket', 'password]', '[REDACTED:password]'],
    ['starts at its opening bracket', '[REDACTED', '[REDACTED:token]'],
  ])(
    'keeps a marker whole when a held value inside it %s',
    (_, value, marker) => {
      const held = [{ kind: 'password', value }];
      expect(redact(marker, held)).toBe(marker);
      expect(redact(`x ${value} y`, held)).toBe('x [REDACTED:password] y');
    },
  );

  it('redacts a held value that starts inside a marker and runs past its end', () => {
    const held = [{ kind: 'password', value: 'password] tail-0001' }];
    expect(redact('[REDACTED:password] tail-0001', held)).toBe(
      '[REDACTED:[REDACTED:password]',
    );
  });

  it.each([`${KEY_HEX}\n`, `${fakes.txHash}\n`])(
    'keeps a text that is only an unlabelled 64-hex value: %j',
    (text) => {
      expect(redact(text, [])).toBe(text);
    },
  );

  it.each([
    [`{"privateKey": "${KEY_HEX}"}`, `{"privateKey": "${PRIVATE_KEY_MARKER}"}`],
    [`key=${KEY_HEX}`, `key=${PRIVATE_KEY_MARKER}`],
    [`{"key": "0x${KEY_HEX}"}`, `{"key": "${PRIVATE_KEY_MARKER}"}`],
  ])('redacts the key form %j', (text, expected) => {
    expect(redact(text, [])).toBe(expected);
  });

  it('keeps addresses and existing markers under secret names', () => {
    for (const text of [
      `staking_token=${fakes.address}`,
      'password=[REDACTED:password]',
    ]) {
      expect(redact(text, [])).toBe(text);
    }
  });

  it('redacts a held env value before the token rule renames it', () => {
    const held = [{ kind: 'env:GENAI_API_KEY', value: fakes.userEnvValue }];
    expect(redact(`{"GENAI_API_KEY": "${fakes.userEnvValue}"}`, held)).toBe(
      '{"GENAI_API_KEY": "[REDACTED:env:GENAI_API_KEY]"}',
    );
  });

  it('redacts the longer of two held values whole', () => {
    const held = [
      { kind: 'env:SHORT', value: 'fakeheld' },
      { kind: 'env:LONG', value: 'fakeheld-rest-of-it' },
    ];
    expect(redact('v fakeheld-rest-of-it', held)).toBe('v [REDACTED:env:LONG]');
  });

  it.each([
    ['secret names', 'token'.repeat(40000)],
    ['JWT starts after -', 'eyJ-'.repeat(50000)],
    ['JWT starts after _', 'eyJ_'.repeat(50000)],
    ['JWT starts after a letter', 'eyJa'.repeat(50000)],
  ])('stays fast on a long run of %s', (_, text) => {
    const start = performance.now();
    expect(redact(text, [])).toBe(text);
    // Linear takes milliseconds; the quadratic form takes tens of seconds.
    expect(performance.now() - start).toBeLessThan(5000);
  });

  /** The names of the cases `redact` gets wrong, or changes again when run on its own output. */
  const vectorFailures = ({ held, cases }: Vectors) =>
    cases
      .filter(
        ({ input, expected }) =>
          redact(input, held) !== expected ||
          redact(expected, held) !== expected,
      )
      .map(({ name }) => name);

  // A copy, so the rules stay pinned whichever middleware is installed.
  it('matches the middleware vectors copied into the fixture', () => {
    const copied = fakes.middlewareVectors as Vectors;
    expect(copied.cases.length).toBeGreaterThan(0);
    expect(vectorFailures(copied)).toEqual([]);
  });

  it('matches middleware redaction vectors, and the fixture copies them', () => {
    const vectorsPath = pinnedMiddlewareVectorsPath();
    expect(vectorsPath && existsSync(vectorsPath)).toBe(true);
    const vectors: Vectors = JSON.parse(
      readFileSync(vectorsPath as string, 'utf-8'),
    );

    expect(vectors.cases.length).toBeGreaterThan(0);
    expect(vectorFailures(vectors)).toEqual([]);
    expect(fakes.middlewareVectors).toEqual({
      held: vectors.held,
      cases: vectors.cases,
    });
  });
});

describe('sanitizeLogs', () => {
  it('requires the held values', () => {
    expect(() =>
      sanitizeLogs({ name: 'x.log', data: 'line' } as Parameters<
        typeof sanitizeLogs
      >[0]),
    ).toThrow(TypeError);
  });

  it('names its errors ExportFileError', () => {
    expect(new ExportFileError('unreadable').name).toBe('ExportFileError');
  });

  it('accepts only the report reasons', () => {
    expect(() => new ExportFileError('timeout' as 'unreadable')).toThrow(
      TypeError,
    );
  });

  it('writes the data with usernames and secrets redacted', () => {
    const written = sanitizeLogs({
      name: 'electron.log',
      data: `/home/alice/.operate ${fakes.launchToken}`,
      held: [{ kind: 'token', value: fakes.launchToken }],
    });

    expect(readFileSync(written as string, 'utf-8')).toBe(
      `/home/*******/.operate ${TOKEN_MARKER}`,
    );
  });

  it('redacts a held value a home path runs into before hiding the username', () => {
    const value = 'sk-AbCdEf/GhIjKlMnOpQrSt';
    const written = sanitizeLogs({
      name: 'electron.log',
      data: `HOME is /home/alice\n[agent] using api key ${value}\n`,
      held: [{ kind: 'env:OPENAI_API_KEY', value }],
    });

    const exported = readFileSync(written as string, 'utf-8');
    expect(exported).not.toContain('GhIjKlMnOpQrSt');
    expect(exported).toContain('[REDACTED:env:OPENAI_API_KEY]');
  });

  it('returns null for a missing file', () => {
    expect(
      sanitizeLogs({
        name: 'x.log',
        filePath: join(mockTempDir, 'missing'),
        held: [],
      }),
    ).toBeNull();
  });

  it('throws an unreadable error and writes nothing when the file cannot be read', () => {
    const directory = mkdtempSync(join(mockTempDir, 'dir-'));

    expect(() =>
      sanitizeLogs({ name: 'unreadable.log', filePath: directory, held: [] }),
    ).toThrow(expect.objectContaining({ reason: 'unreadable' }));
    expect(existsSync(join(mockTempDir, 'unreadable.log'))).toBe(false);
  });

  it('throws a redaction_failed error and writes nothing when redaction throws', () => {
    const held = [{ value: 'held-without-kind' }] as Sanitizers.HeldValue[];

    expect(() =>
      sanitizeLogs({ name: 'broken.log', data: 'line', held }),
    ).toThrow(ExportFileError);
    expect(() =>
      sanitizeLogs({ name: 'broken.log', data: 'line', held }),
    ).toThrow(expect.objectContaining({ reason: 'redaction_failed' }));
    expect(existsSync(join(mockTempDir, 'broken.log'))).toBe(false);
  });
});
