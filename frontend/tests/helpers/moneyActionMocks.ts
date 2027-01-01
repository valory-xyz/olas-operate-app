/* eslint-disable @typescript-eslint/no-var-requires */

export const mockUpdateBalances = jest.fn().mockResolvedValue(undefined);
export const mockRefetchRequirements = jest.fn().mockResolvedValue([]);

/**
 * The `@/hooks` of a money screen that send and show a result for real. The
 * screen's test also mocks the two context hooks with the mocks below.
 */
export const realMoneyHooks = () => ({
  useMoneyAction: require('../../hooks/useMoneyAction').useMoneyAction,
  useInsufficientGasModal: require('../../hooks/useInsufficientGasModal')
    .useInsufficientGasModal,
});

export const balanceContextMock = () => ({
  useBalanceContext: () => ({
    updateBalances: mockUpdateBalances,
    getStakedOlasBalanceByServiceConfigId: () => 20,
  }),
});

export const requirementsContextMock = () => ({
  useBalanceAndRefillRequirementsContext: () => ({
    refetch: mockRefetchRequirements,
  }),
});
