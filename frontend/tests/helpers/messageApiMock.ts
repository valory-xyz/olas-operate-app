export const mockMessageSuccess = jest.fn();
export const mockMessageError = jest.fn();

/** Stands in for `context/MessageProvider`; assert on the two mocks above. */
export const messageProviderMock = {
  useMessageApi: () => ({
    success: mockMessageSuccess,
    error: mockMessageError,
  }),
};
