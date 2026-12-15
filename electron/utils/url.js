/** `new URL(url)`, or null when `url` does not parse. */
const parseUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/** `url` for a log line: never its query or fragment. */
const withoutQuery = (url) => {
  const parsed = parseUrl(url);
  if (!parsed) return '<unparseable URL>';
  parsed.search = '';
  parsed.hash = '';
  return parsed.href;
};

module.exports = { parseUrl, withoutQuery };
