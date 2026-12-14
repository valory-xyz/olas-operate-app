import Document, { DocumentContext } from 'next/document';

import PearlDocument from '../../pages/_document';

describe('_document', () => {
  beforeEach(() => {
    jest
      .spyOn(Document, 'getInitialProps')
      .mockResolvedValue({ html: '<div></div>', styles: undefined });
  });

  afterEach(() => jest.restoreAllMocks());

  const contextWith = (headers: Record<string, string | string[]>) =>
    ({ req: { headers } }) as unknown as DocumentContext;

  it("passes the request's CSP nonce to the document", async () => {
    const props = await PearlDocument.getInitialProps(
      contextWith({ 'x-nonce': 'request-nonce' }),
    );
    expect(props.nonce).toBe('request-nonce');
    expect(props.html).toBe('<div></div>');
  });

  it('renders no nonce without one on the request', async () => {
    await expect(
      PearlDocument.getInitialProps(contextWith({})),
    ).resolves.toEqual(expect.objectContaining({ nonce: undefined }));
    await expect(
      PearlDocument.getInitialProps({} as DocumentContext),
    ).resolves.toEqual(expect.objectContaining({ nonce: undefined }));
  });
});
