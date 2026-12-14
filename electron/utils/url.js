/** `new URL(url)`, or null when `url` does not parse. */
const parseUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

module.exports = { parseUrl };
