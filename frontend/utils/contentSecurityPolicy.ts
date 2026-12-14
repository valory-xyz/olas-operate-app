import {
  AGENT_SERVER_URL,
  BACKEND_URL,
  ON_RAMP_GATEWAY_URL,
  WEB3AUTH_GATEWAY_URL,
} from '@/constants/urls';

/** Pages read the nonce from here; Chromium hides `nonce` attributes from scripts. */
export const CSP_NONCE_META = 'csp-nonce';

/** The request header that carries the document's nonce from the middleware to `_document`. */
export const CSP_NONCE_HEADER = 'x-nonce';

export const CSP_REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

/** 16 random bytes, base64: a new one for every document. */
export const createCspNonce = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

/**
 * The policy for Pearl's pages. Dev adds what `next dev` needs: `eval` for
 * fast refresh and the HMR websocket.
 */
export const buildContentSecurityPolicy = ({
  nonce,
  isDev,
}: {
  nonce: string;
  isDev: boolean;
}) => {
  const nonceSource = `'nonce-${nonce}'`;
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", nonceSource, ...(isDev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", nonceSource],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-src': [ON_RAMP_GATEWAY_URL, `${WEB3AUTH_GATEWAY_URL}/`],
    'connect-src': [
      "'self'",
      new URL(BACKEND_URL).origin,
      AGENT_SERVER_URL,
      'https:',
      ...(isDev ? ['ws://localhost:*'] : []),
    ],
  };
  return Object.entries(directives)
    .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
    .join('; ');
};

/** The nonce `_document` rendered for this page, if any. */
export const readCspNonce = () =>
  typeof document === 'undefined'
    ? undefined
    : (document
        .querySelector<HTMLMetaElement>(`meta[property="${CSP_NONCE_META}"]`)
        ?.getAttribute('content') ?? undefined);

/** `uri` without its query or fragment; keywords such as `inline` pass through. */
const withoutQuery = (uri: string) => {
  try {
    const { origin, pathname } = new URL(uri);
    return origin === 'null' ? uri.split(/[?#]/)[0] : `${origin}${pathname}`;
  } catch {
    return uri;
  }
};

/** A line for Pearl's logs: the directive, what it matched and the page, with no query. */
export const describeCspViolation = ({
  effectiveDirective,
  blockedURI,
  documentURI,
}: Pick<
  SecurityPolicyViolationEvent,
  'effectiveDirective' | 'blockedURI' | 'documentURI'
>) =>
  `[CSP report-only] ${effectiveDirective} would block ${withoutQuery(blockedURI || 'inline')} on ${withoutQuery(documentURI)}`;
