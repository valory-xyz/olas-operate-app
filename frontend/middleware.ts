import { NextRequest, NextResponse } from 'next/server';

import {
  buildContentSecurityPolicy,
  createCspNonce,
  CSP_NONCE_HEADER,
  CSP_REPORT_ONLY_HEADER,
} from '@/utils/contentSecurityPolicy';

/**
 * Every page gets the report-only policy with a nonce of its own, which
 * `_document` reads from the request to stamp Next's scripts and pass on to
 * antd and styled-components.
 */
export function middleware(request: NextRequest) {
  const nonce = createCspNonce();
  const policy = buildContentSecurityPolicy({
    nonce,
    isDev: process.env.NODE_ENV === 'development',
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CSP_NONCE_HEADER, nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_REPORT_ONLY_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Documents only: not Next's assets, data requests or public files.
      source: '/((?!_next/|.*\\..*).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
