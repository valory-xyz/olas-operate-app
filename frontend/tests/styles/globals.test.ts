import { readFileSync } from 'fs';
import { join } from 'path';

// Jest loads no global SCSS, so this pins the utilities the suites assert only by class name.
const css = readFileSync(join(__dirname, '../../styles/globals.scss'), 'utf8');

const ruleOf = (selector: string) =>
  css.match(new RegExp(`\\n\\${selector} \\{([^}]*)\\}`))?.[1].trim();

describe('globals.scss utilities', () => {
  it.each([
    ['.pl-8', 'padding-left: 8px !important;'],
    [
      '.py-4',
      'padding-top: 4px !important;\n  padding-bottom: 4px !important;',
    ],
    ['.rounded-6', 'border-radius: 6px'],
    ['.rounded-8', 'border-radius: 8px'],
  ])('%s', (selector, declarations) => {
    expect(ruleOf(selector)).toBe(declarations);
  });
});
