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

/** Where violations raised before the app mounts wait to be logged. */
export const EARLY_CSP_VIOLATIONS_KEY = '__pearlCspViolations';

const CSP_VIOLATION_FIELDS = [
  'effectiveDirective',
  'blockedURI',
  'documentURI',
] as const;

export type CspViolation = Pick<
  SecurityPolicyViolationEvent,
  (typeof CSP_VIOLATION_FIELDS)[number]
>;

const violationFieldEntries = CSP_VIOLATION_FIELDS.map(
  (field) => `${field}:e.${field}`,
).join(',');

/** `_document`'s first script: buffers violations until `useCspViolationLogger` takes them. */
export const EARLY_CSP_VIOLATION_COLLECTOR = `window.${EARLY_CSP_VIOLATIONS_KEY}=[];document.addEventListener('securitypolicyviolation',function(e){var b=window.${EARLY_CSP_VIOLATIONS_KEY};if(b)b.push({${violationFieldEntries}});});`;

export const createCspNonce = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

/** Dev adds `eval` and the HMR websocket for `next dev`. */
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

/** `uri` without credentials, query or fragment; keywords such as `inline` pass through. */
const urlForLog = (uri: string) => {
  try {
    const url = new URL(uri);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.href;
  } catch {
    return uri;
  }
};

/** A line for Pearl's logs: the directive, what it matched and the page, with no query. */
export const describeCspViolation = ({
  effectiveDirective,
  blockedURI,
  documentURI,
}: CspViolation) =>
  `[CSP report-only] ${effectiveDirective} would block ${urlForLog(blockedURI || 'inline')} on ${urlForLog(documentURI)}`;
