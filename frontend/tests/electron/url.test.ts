import type * as Url from '../../../electron/utils/url';

const { parseUrl, urlForLog } = jest.requireActual<typeof Url>(
  '../../../electron/utils/url',
);

describe('parseUrl', () => {
  it('parses a URL, and is null for anything else', () => {
    expect(parseUrl('https://other.example/a')?.host).toBe('other.example');
    expect(parseUrl('not a url')).toBeNull();
  });
});

describe('urlForLog', () => {
  it.each([
    ['https://other.example/cb?code=1#frag', 'https://other.example/cb'],
    ['http://127.0.0.1:8716/x?y=2', 'http://127.0.0.1:8716/x'],
    ['file:///etc/hosts?q', 'file:///etc/hosts'],
    ['smb://host/share?q', 'smb://host/share'],
    ['https://user:secret@other.example/x?q', 'https://other.example/x'],
    ['data:text/html,<p>hi</p>', 'data:text/html,<p>hi</p>'],
    ['not a url?secret', '<unparseable URL>'],
  ])('%s is logged as %s', (url, logged) => {
    expect(urlForLog(url)).toBe(logged);
  });
});
