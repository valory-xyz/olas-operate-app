import type * as Url from '../../../electron/utils/url';

const { MAX_LOGGED_URL_LENGTH, parseUrl, urlForLog } = jest.requireActual<
  typeof Url
>('../../../electron/utils/url');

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
    ['smb://host/share?q', 'smb:<redacted>'],
    ['https://user:secret@other.example/x?q', 'https://other.example/x'],
    ['data:text/html,<p>hi</p>', 'data:<redacted>'],
    ['javascript:alert(1)', 'javascript:<redacted>'],
    ['blob:https://other.example/1234', 'blob:<redacted>'],
    ['mailto:someone@example.com', 'mailto:<redacted>'],
    ['not a url?secret', '<unparseable URL>'],
  ])('%s is logged as %s', (url, logged) => {
    expect(urlForLog(url)).toBe(logged);
  });
});

describe('urlForLog length', () => {
  it('cuts a long URL to the limit', () => {
    const base = 'https://other.example/';
    const logged = urlForLog(`${base}${'a'.repeat(MAX_LOGGED_URL_LENGTH * 4)}`);

    expect(logged).toBe(
      `${`${base}${'a'.repeat(MAX_LOGGED_URL_LENGTH)}`.slice(0, MAX_LOGGED_URL_LENGTH)}<truncated>`,
    );
  });

  it('keeps a URL at the limit whole', () => {
    const base = 'https://other.example/';
    const url = `${base}${'a'.repeat(MAX_LOGGED_URL_LENGTH - base.length)}`;

    expect(urlForLog(url)).toBe(url);
  });
});
