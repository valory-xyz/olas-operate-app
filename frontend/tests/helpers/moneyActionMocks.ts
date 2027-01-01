/* eslint-disable @typescript-eslint/no-var-requires */

export const mockUpdateBalances = jest.fn().mockResolvedValue(undefined);
export const mockExpireBalances = jest.fn();
export const mockRefetchRequirements = jest.fn().mockResolvedValue([]);

/** The real money hooks; the test also mocks the two context hooks below. */
export const realMoneyHooks = () => ({
  useMoneyAction: require('../../hooks/useMoneyAction').useMoneyAction,
  useInsufficientGasModal: require('../../hooks/useInsufficientGasModal')
    .useInsufficientGasModal,
});

export const balanceContextMock = () => ({
  useBalanceContext: () => ({
    updateBalances: mockUpdateBalances,
    expireBalances: mockExpireBalances,
    getStakedOlasBalanceByServiceConfigId: () => 20,
  }),
});

export const requirementsContextMock = () => ({
  useBalanceAndRefillRequirementsContext: () => ({
    refetch: mockRefetchRequirements,
  }),
});
