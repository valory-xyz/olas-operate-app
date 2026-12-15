/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { config, middleware } from '../middleware';

const PEARL = 'http://localhost:3000';

const nonceOf = (policy: string) =>
  policy.match(/'nonce-([^']+)'/)?.[1] ?? null;

const run = (path = '/') => middleware(new NextRequest(`${PEARL}${path}`));

/** The headers Next forwards to the page for this request. */
const forwardedRequestHeader = (
  response: ReturnType<typeof middleware>,
  name: string,
) => response.headers.get(`x-middleware-request-${name}`);

describe('CSP middleware', () => {
  it('report-only header and nonce on every page', () => {
    ['/', '/onramp', '/web3auth', '/web3auth-swap-owner'].forEach((path) => {
      const response = run(path);
      const policy = response.headers.get(
        'Content-Security-Policy-Report-Only',
      );

      expect(policy).toEqual(expect.stringContaining("default-src 'self'"));
      expect(response.headers.get('Content-Security-Policy')).toBeNull();
      const nonce = nonceOf(policy!);
      expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(forwardedRequestHeader(response, 'x-nonce')).toBe(nonce);
    });
  });

  it('uses one nonce for scripts and styles, and a new one per document', () => {
    const first = run().headers.get('Content-Security-Policy-Report-Only')!;
    const second = run().headers.get('Content-Security-Policy-Report-Only')!;

    const nonce = nonceOf(first);
    expect(first).toContain(`script-src 'self' 'nonce-${nonce}'`);
    expect(first).toContain(`style-src 'self' 'nonce-${nonce}'`);
    expect(nonceOf(second)).not.toBe(nonce);
  });

  it("matches pages only, not Next's assets or public files", () => {
    const { source } = config.matcher[0];
    const matches = (path: string) => new RegExp(`^${source}$`).test(path);

    expect(matches('/')).toBe(true);
    expect(matches('/onramp')).toBe(true);
    expect(matches('/_next/static/chunks/main.js')).toBe(false);
    expect(matches('/favicon.ico')).toBe(false);
  });

  it('skips prefetch requests', () => {
    expect(config.matcher[0].missing).toEqual([
      { type: 'header', key: 'next-router-prefetch' },
      { type: 'header', key: 'purpose', value: 'prefetch' },
    ]);
  });
});

describe('CSP middleware policy by environment', () => {
  const policyOf = (response: ReturnType<typeof middleware>) =>
    response.headers.get('Content-Security-Policy-Report-Only')!;

  it('production allows neither eval nor the HMR websocket', () => {
    const policy = policyOf(run());
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).not.toContain('ws://localhost:*');
  });

  it('dev allows eval and the HMR websocket', async () => {
    let devMiddleware: typeof middleware = middleware;
    await jest.isolateModulesAsync(async () => {
      jest.doMock('../constants/env', () => ({ isDev: true }));
      devMiddleware = (await import('../middleware')).middleware;
    });
    const policy = policyOf(devMiddleware(new NextRequest(`${PEARL}/`)));
    expect(policy).toContain("script-src 'self' 'nonce-");
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain('ws://localhost:*');
  });
});
