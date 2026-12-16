import {
  AGENT_SERVER_URL,
  ON_RAMP_GATEWAY_URL,
  WEB3AUTH_GATEWAY_URL,
} from '../../constants/urls';
import {
  buildContentSecurityPolicy,
  describeCspViolation,
  readCspNonce,
} from '../../utils/contentSecurityPolicy';

const directives = (policy: string) =>
  Object.fromEntries(
    policy.split('; ').map((directive) => {
      const [name, ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );

describe('buildContentSecurityPolicy', () => {
  it('builds the production policy', () => {
    expect(
      directives(buildContentSecurityPolicy({ nonce: 'abc', isDev: false })),
    ).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'", "'nonce-abc'"],
      'style-src': ["'self'", "'nonce-abc'"],
      'object-src': ["'none'"],
      'base-uri': ["'none'"],
      'form-action': ["'self'"],
      'frame-src': [ON_RAMP_GATEWAY_URL, `${WEB3AUTH_GATEWAY_URL}/`],
      'connect-src': [
        "'self'",
        'https://localhost:8000',
        AGENT_SERVER_URL,
        'https:',
      ],
    });
  });

  it('adds eval and the HMR websocket in dev only', () => {
    const dev = directives(
      buildContentSecurityPolicy({ nonce: 'abc', isDev: true }),
    );
    expect(dev['script-src']).toEqual([
      "'self'",
      "'nonce-abc'",
      "'unsafe-eval'",
    ]);
    expect(dev['connect-src']).toContain('ws://localhost:*');
    expect(dev['style-src']).toEqual(["'self'", "'nonce-abc'"]);
  });
});

describe('readCspNonce', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('reads the nonce _document rendered', () => {
    document.head.innerHTML =
      '<meta property="csp-nonce" content="rendered-nonce">';
    expect(readCspNonce()).toBe('rendered-nonce');
  });

  it('is undefined on a page without one', () => {
    expect(readCspNonce()).toBeUndefined();
  });
});

describe('describeCspViolation', () => {
  it('names the directive, what it matched and the page, without the query', () => {
    expect(
      describeCspViolation({
        effectiveDirective: 'img-src',
        blockedURI: 'https://other.example/a.png?wallet=0x1#x',
        documentURI: 'http://localhost:3000/onramp?walletAddress=0x1',
      }),
    ).toBe(
      '[CSP report-only] img-src would block https://other.example/a.png on http://localhost:3000/onramp',
    );
  });

  it('names inline content', () => {
    expect(
      describeCspViolation({
        effectiveDirective: 'script-src-elem',
        blockedURI: '',
        documentURI: 'http://localhost:3000/',
      }),
    ).toBe(
      '[CSP report-only] script-src-elem would block inline on http://localhost:3000/',
    );
  });

  it.each([
    ['about:blank?x=1', 'about:blank'],
    ['https://user:secret@other.example/a?b', 'https://other.example/a'],
    ['blob:http://localhost:3000/abc#frag', 'blob:http://localhost:3000/abc'],
  ])('logs %s without credentials or query', (blockedURI, logged) => {
    expect(
      describeCspViolation({
        effectiveDirective: 'frame-src',
        blockedURI,
        documentURI: 'http://localhost:3000/',
      }),
    ).toBe(
      `[CSP report-only] frame-src would block ${logged} on http://localhost:3000/`,
    );
  });
});
