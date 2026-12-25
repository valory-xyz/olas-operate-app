export const mockMessageSuccess = jest.fn();
export const mockMessageError = jest.fn();

export const messageProviderMock = {
  useMessageApi: () => ({
    success: mockMessageSuccess,
    error: mockMessageError,
  }),
};
