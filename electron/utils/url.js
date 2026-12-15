/** `new URL(url)`, or null when `url` does not parse. */
const parseUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/** `url` for a log line: never its credentials, query or fragment. */
const urlForLog = (url) => {
  const parsed = parseUrl(url);
  if (!parsed) return '<unparseable URL>';
  parsed.username = '';
  parsed.password = '';
  parsed.search = '';
  parsed.hash = '';
  return parsed.href;
};

module.exports = { parseUrl, urlForLog };
