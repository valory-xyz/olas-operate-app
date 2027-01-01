/** jsdom has no `Response`; these stand in for what `fetch` resolves with. */
export const makeTextResponse = (text: string, status = 200) =>
  ({
    ok: status < 400,
    status,
    json: async () => JSON.parse(text),
  }) as Response;

export const makeJsonResponse = (body: unknown, status = 200) =>
  makeTextResponse(JSON.stringify(body), status);
