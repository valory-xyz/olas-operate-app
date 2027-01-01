/** An error's code or class name, never its message, which can quote content or a held value. */
const errorLabel = (e) => e?.code ?? e?.name ?? 'unknown';

module.exports = { errorLabel };
