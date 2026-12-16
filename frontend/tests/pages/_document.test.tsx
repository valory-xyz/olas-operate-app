import Document, { DocumentContext, Head, NextScript } from 'next/document';
import { isValidElement, ReactElement, ReactNode } from 'react';

import PearlDocument from '../../pages/_document';
import { EARLY_CSP_VIOLATION_COLLECTOR } from '../../utils/contentSecurityPolicy';

type AnyElement = ReactElement<{
  children?: ReactNode;
  [prop: string]: unknown;
}>;

/** Every element in the tree `render()` returns; Next's tags need its render context to mount. */
const elementsOf = (node: ReactNode): AnyElement[] => {
  if (Array.isArray(node)) return node.flatMap(elementsOf);
  if (!isValidElement(node)) return [];
  const element = node as AnyElement;
  return [element, ...elementsOf(element.props.children)];
};

const renderDocument = (nonce?: string) =>
  elementsOf(new PearlDocument({ nonce } as never).render());

const propsOf = (elements: AnyElement[], type: unknown) =>
  elements.find((element) => element.type === type)?.props;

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

  it("renders the nonce for the page and stamps Next's head and scripts with it", () => {
    const elements = renderDocument('request-nonce');

    expect(propsOf(elements, 'meta')).toEqual({
      property: 'csp-nonce',
      content: 'request-nonce',
    });
    expect(propsOf(elements, Head)?.nonce).toBe('request-nonce');
    expect(propsOf(elements, NextScript)?.nonce).toBe('request-nonce');
  });

  it('starts collecting CSP violations first, in a nonced script', () => {
    const script = propsOf(renderDocument('request-nonce'), 'script');
    expect(script).toEqual({
      nonce: 'request-nonce',
      dangerouslySetInnerHTML: { __html: EARLY_CSP_VIOLATION_COLLECTOR },
    });
  });

  it('renders no nonce meta or collector without a nonce', () => {
    const elements = renderDocument();
    expect(propsOf(elements, 'meta')).toBeUndefined();
    expect(propsOf(elements, 'script')).toBeUndefined();
  });
});
