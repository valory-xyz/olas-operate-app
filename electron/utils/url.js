const parseUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const LOGGED_URL_SCHEMES = ['https:', 'http:', 'file:'];
const MAX_LOGGED_URL_LENGTH = 1024;

/**
 * `url` for a log line: never its credentials, query or fragment, only the scheme of
 * any other kind of URL (`data:`, `blob:`, `javascript:` carry their content), and at
 * most `MAX_LOGGED_URL_LENGTH` characters.
 */
const urlForLog = (url) => {
  const parsed = parseUrl(url);
  if (!parsed) return '<unparseable URL>';
  if (!LOGGED_URL_SCHEMES.includes(parsed.protocol)) {
    return `${parsed.protocol}<redacted>`;
  }
  parsed.username = '';
  parsed.password = '';
  parsed.search = '';
  parsed.hash = '';
  const { href } = parsed;
  return href.length > MAX_LOGGED_URL_LENGTH
    ? `${href.slice(0, MAX_LOGGED_URL_LENGTH)}<truncated>`
    : href;
};

module.exports = { MAX_LOGGED_URL_LENGTH, parseUrl, urlForLog };
