import Document, {
  DocumentContext,
  DocumentInitialProps,
  Head,
  Html,
  Main,
  NextScript,
} from 'next/document';

import {
  CSP_NONCE_HEADER,
  CSP_NONCE_META,
  EARLY_CSP_VIOLATION_COLLECTOR,
} from '@/utils/contentSecurityPolicy';

type PearlDocumentProps = DocumentInitialProps & { nonce?: string };

/** Stamps Next's tags with this document's CSP nonce and hands it to the page. */
export default class PearlDocument extends Document<PearlDocumentProps> {
  static async getInitialProps(
    context: DocumentContext,
  ): Promise<PearlDocumentProps> {
    const initialProps = await Document.getInitialProps(context);
    const nonce = context.req?.headers[CSP_NONCE_HEADER];
    return {
      ...initialProps,
      nonce: typeof nonce === 'string' ? nonce : undefined,
    };
  }

  render() {
    const { nonce } = this.props;
    return (
      <Html lang="en">
        <Head nonce={nonce}>
          {nonce && <meta property={CSP_NONCE_META} content={nonce} />}
          {nonce && (
            <script
              nonce={nonce}
              dangerouslySetInnerHTML={{
                __html: EARLY_CSP_VIOLATION_COLLECTOR,
              }}
            />
          )}
        </Head>
        <body>
          <Main />
          <NextScript nonce={nonce} />
        </body>
      </Html>
    );
  }
}
