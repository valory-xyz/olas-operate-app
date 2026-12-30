/** Every address Pearl is configured with is written in its exact EIP-55 checksum spelling. */

import { utils } from 'ethers';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';

const FRONTEND_DIR = join(__dirname, '../..');
const MULTICALL_FILE = 'utils/setupMulticall.ts';

const listSourceFiles = (dir: string): string[] =>
  readdirSync(join(FRONTEND_DIR, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return listSourceFiles(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    },
  );

const CONFIGURED_FILES = [
  ...listSourceFiles('config'),
  ...listSourceFiles('constants'),
  MULTICALL_FILE,
];

// The look-arounds keep longer hex values, such as 32-byte hashes, from matching.
const ADDRESS_PATTERN = /(?<![0-9a-z])0x[0-9a-f]{40}(?![0-9a-f])/gi;

/** Addresses inside the string and template literals of a source; comments are not literals. */
const findAddresses = (source: string): string[] => {
  const addresses: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      addresses.push(...(node.text.match(ADDRESS_PATTERN) ?? []));
    }
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile('source.tsx', source, ts.ScriptTarget.Latest, false),
  );
  return addresses;
};

const findMisspelledAddresses = (source: string): string[] =>
  findAddresses(source).filter(
    (address) => utils.getAddress(address.toLowerCase()) !== address,
  );

const readSource = (file: string) =>
  readFileSync(join(FRONTEND_DIR, file), 'utf8');

const USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const USDC_WRONG_CAPITALS = '0xA0b86991c6218b36c1d19D4a2e9EB0CE3606EB48';
const USDC_LOWER_CASE = USDC.toLowerCase();

describe('configured addresses', () => {
  it('are all in their exact checksum spelling', () => {
    const misspelled = CONFIGURED_FILES.flatMap((file) =>
      findMisspelledAddresses(readSource(file)).map(
        (address) => `${file}: ${address}`,
      ),
    );
    expect(misspelled).toEqual([]);
  });

  it.each([
    'config/tokens.ts',
    'config/stakingPrograms/mode.ts',
    'constants/serviceTemplates/service/babydegen.ts',
    MULTICALL_FILE,
  ])('are found in %s', (file) => {
    expect(CONFIGURED_FILES).toContain(file);
    expect(findAddresses(readSource(file))).not.toEqual([]);
  });
});

describe('findMisspelledAddresses', () => {
  it.each([
    ['wrong capitals', `const a = '${USDC_WRONG_CAPITALS}';`],
    ['an object key', `const a = { '${USDC_WRONG_CAPITALS}': 1 };`],
    ['JSON in a string', `const a = '{"${USDC_WRONG_CAPITALS}":"1"}';`],
    ['a template', `const a = \`\${b}/${USDC_WRONG_CAPITALS}/\${c}\`;`],
  ])('names an address in %s', (_, source) => {
    expect(findMisspelledAddresses(source)).toEqual([USDC_WRONG_CAPITALS]);
  });

  it('names an address all in lower case', () => {
    expect(findMisspelledAddresses(`const a = '${USDC_LOWER_CASE}';`)).toEqual([
      USDC_LOWER_CASE,
    ]);
  });

  it.each([
    ['the checksum spelling', `const a = '${USDC}';`],
    ['a line comment', `// https://etherscan.io/token/${USDC_LOWER_CASE}`],
    ['a block comment', `/** @link ${USDC_WRONG_CAPITALS} */ const a = 1;`],
    ['a 32-byte value', `const a = '0x${'ab'.repeat(32)}';`],
    [
      'an address padded to 32 bytes',
      `const a = '0x${'0'.repeat(24)}${USDC_LOWER_CASE.slice(2)}';`,
    ],
  ])('accepts %s', (_, source) => {
    expect(findMisspelledAddresses(source)).toEqual([]);
  });
});
