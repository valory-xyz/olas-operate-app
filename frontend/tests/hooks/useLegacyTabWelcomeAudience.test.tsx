import { render, renderHook } from '@testing-library/react';

import { LegacyTabWelcomeAudience } from '../../components/LegacyTabWelcome/Audience';
import { AgentMap } from '../../constants/agent';
import { MiddlewareChainMap } from '../../constants/chains';
import { useLegacyTabWelcomeAudience } from '../../hooks/useLegacyTabWelcomeAudience';
import { PearlStore } from '../../types/ElectronApi';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  makeConnectService,
  makeMiddlewareService,
  makePearlStore,
  MOCK_SERVICE_CONFIG_ID_2,
} from '../helpers/factories';

const mockStoreSet = jest.fn();
const mockUseStore = jest.fn();
const mockUseServices = jest.fn();

// Breaks the config/chains ↔ constants/providers cycle; see tests/TEST_PLAN.md.
jest.mock('../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock(
  'ethers-multicall',
  () => jest.requireActual('../mocks/ethersMulticall').ethersMulticallMock,
);
jest.mock('../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ store: { set: mockStoreSet } }),
}));
jest.mock('../../hooks/useStore', () => ({ useStore: () => mockUseStore() }));
jest.mock('../../hooks/useServices', () => ({
  useServices: () => mockUseServices(),
}));

const omenstrat = makeMiddlewareService();
const connect = makeConnectService(MiddlewareChainMap.GNOSIS, {
  service_config_id: MOCK_SERVICE_CONFIG_ID_2,
});
const getAgentTypeFromService = (serviceConfigId: string) =>
  serviceConfigId === MOCK_SERVICE_CONFIG_ID_2
    ? AgentMap.Connect
    : AgentMap.PredictTrader;

type State = {
  store?: PearlStore;
  services?: object[];
  isStoreRead?: boolean;
};

const mockState = ({ store, services, isStoreRead = true }: State) => {
  mockUseStore.mockReturnValue({ storeState: store, isStoreRead });
  mockUseServices.mockReturnValue({
    services,
    getAgentTypeFromService,
  });
};

const setup = (state: State) => {
  mockState(state);
  const { rerender } = renderHook(() => useLegacyTabWelcomeAudience());
  return {
    update: (next: State) => {
      mockState(next);
      rerender();
    },
  };
};

const decisions = () =>
  mockStoreSet.mock.calls
    .filter(([key]) => key === 'legacyTabWelcome')
    .map(([, value]) => value);

describe('useLegacyTabWelcomeAudience', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is pending for an existing user with an unarchived legacy agent', () => {
    mockState({ store: makePearlStore({}), services: [connect, omenstrat] });
    render(<LegacyTabWelcomeAudience />);
    expect(decisions()).toEqual(['pending']);
  });

  it.each([
    ['has only Connect agents', {}, [connect]],
    [
      'archived every legacy agent',
      { archivedInstances: [DEFAULT_SERVICE_CONFIG_ID] },
      [connect, omenstrat],
    ],
  ])('is done for a user who %s', (_, store, services) => {
    setup({ store: makePearlStore(store), services });
    expect(decisions()).toEqual(['done']);
  });

  it('never becomes pending for a new user who then adds Omenstrat', () => {
    const { update } = setup({ store: makePearlStore({}), services: [] });
    expect(decisions()).toEqual(['done']);

    update({
      store: makePearlStore({ legacyTabWelcome: 'done' }),
      services: [omenstrat],
    });
    expect(decisions()).toEqual(['done']);
  });

  it('waits for the old archive setting to migrate, then decides', () => {
    const { update } = setup({
      store: makePearlStore({ archivedAgents: [AgentMap.PredictTrader] }),
      services: [omenstrat],
    });
    expect(decisions()).toEqual([]);

    update({
      store: makePearlStore({
        archivedAgents: [],
        archivedInstances: [DEFAULT_SERVICE_CONFIG_ID],
      }),
      services: [omenstrat],
    });
    expect(decisions()).toEqual(['done']);
  });

  it('is done for old archive data with no agents left to migrate', () => {
    setup({
      store: makePearlStore({ archivedAgents: [AgentMap.PredictTrader] }),
      services: [],
    });
    expect(decisions()).toEqual(['done']);
  });

  it('stays undecided while the list failed to load, and decides at the next load', () => {
    const store = makePearlStore({});
    const { update } = setup({ store, services: undefined });
    expect(decisions()).toEqual([]);

    update({ store, services: [omenstrat] });
    expect(decisions()).toEqual(['pending']);
  });

  it.each([
    [
      'the store has not loaded',
      { store: undefined, services: [omenstrat], isStoreRead: false },
    ],
    [
      'the store could not be read',
      { store: makePearlStore({}), services: [omenstrat], isStoreRead: false },
    ],
    [
      'the services are still loading',
      { store: makePearlStore({}), services: undefined },
    ],
  ])('stays undecided while %s', (_, state) => {
    setup(state);
    expect(decisions()).toEqual([]);
  });

  it.each(['pending', 'done'] as const)(
    'never decides again once %s',
    (legacyTabWelcome) => {
      setup({
        store: makePearlStore({ legacyTabWelcome }),
        services: [omenstrat],
      });
      expect(decisions()).toEqual([]);
    },
  );
});
