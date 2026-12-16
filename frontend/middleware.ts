import { NextRequest, NextResponse } from 'next/server';

import { isDev } from '@/constants/env';
import {
  buildContentSecurityPolicy,
  createCspNonce,
  CSP_NONCE_HEADER,
  CSP_REPORT_ONLY_HEADER,
} from '@/utils/contentSecurityPolicy';

/** A fresh report-only CSP nonce per document. */
export function middleware(request: NextRequest) {
  const nonce = createCspNonce();
  const policy = buildContentSecurityPolicy({ nonce, isDev });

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
