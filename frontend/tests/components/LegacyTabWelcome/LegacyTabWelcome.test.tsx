import { fireEvent, render, screen } from '@testing-library/react';

import { LegacyTabWelcome } from '../../../components/LegacyTabWelcome';
import { AgentMap } from '../../../constants/agent';
import { PearlStore } from '../../../types/ElectronApi';
import {
  DEFAULT_SERVICE_CONFIG_ID,
  makeMiddlewareService,
} from '../../helpers/factories';

const mockStoreSet = jest.fn();
const mockUseStore = jest.fn();
const mockUseServices = jest.fn();
const mockUseCanShowAnnouncement = jest.fn();
let mockBlogUrl: string | undefined;

// Breaks the config/chains ↔ constants/providers cycle; see tests/TEST_PLAN.md.
jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));
jest.mock(
  'ethers-multicall',
  () => jest.requireActual('../../mocks/ethersMulticall').ethersMulticallMock,
);
jest.mock('../../../constants/urls', () => ({
  ...jest.requireActual('../../../constants/urls'),
  get LEGACY_TAB_BLOG_URL() {
    return mockBlogUrl;
  },
}));
jest.mock('../../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ store: { set: mockStoreSet } }),
}));
jest.mock('../../../hooks/useStore', () => ({
  useStore: () => mockUseStore(),
}));
jest.mock('../../../hooks/useServices', () => ({
  useServices: () => mockUseServices(),
}));
jest.mock('../../../hooks/useCanShowAnnouncement', () => ({
  useCanShowAnnouncement: () => mockUseCanShowAnnouncement(),
}));

const TITLE = 'Legacy Agents Have Their Own Tab';
const BLOG_URL = 'https://olas.network/blog/legacy-tab';

const mockState = (store: PearlStore = {}, canShow = true) => {
  mockUseStore.mockReturnValue({
    storeState: {
      legacyTabWelcome: 'pending',
      connectStakingAnnouncementSeen: true,
      ...store,
    },
  });
  mockUseCanShowAnnouncement.mockReturnValue(canShow);
  mockUseServices.mockReturnValue({
    services: [makeMiddlewareService()],
    getAgentTypeFromService: () => AgentMap.PredictTrader,
  });
};

const setup = (store?: PearlStore, canShow?: boolean) => {
  mockState(store, canShow);
  return render(<LegacyTabWelcome />);
};

describe('LegacyTabWelcome', () => {
  beforeEach(() => jest.clearAllMocks());

  it('explains the Legacy tab while pending', () => {
    setup();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Pearl is moving to one general agent for onchain work. Connect agents are now shown separately, and your other agents are in the Legacy tab.',
      ),
    ).toBeInTheDocument();
  });

  it.each<[string, PearlStore]>([
    ['the audience is undecided', { legacyTabWelcome: undefined }],
    ['it is done', { legacyTabWelcome: 'done' }],
    [
      'the staking announcement is unanswered',
      { connectStakingAnnouncementSeen: undefined },
    ],
    [
      'no unarchived agent belongs in Legacy',
      { archivedInstances: [DEFAULT_SERVICE_CONFIG_ID] },
    ],
  ])('stays hidden while %s', (_, store) => {
    setup(store);
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it('hides for another pop-up, stays pending, and returns afterwards', () => {
    const { rerender } = setup();

    mockState({}, false);
    rerender(<LegacyTabWelcome />);
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
    expect(mockStoreSet).not.toHaveBeenCalled();

    mockState();
    rerender(<LegacyTabWelcome />);
    expect(screen.getByText(TITLE)).toBeInTheDocument();
  });

  it('stays open on Escape and on a click outside', () => {
    setup();
    fireEvent.keyDown(screen.getByRole('dialog'), {
      key: 'Escape',
      keyCode: 27,
    });
    fireEvent.click(document.querySelector('.ant-modal-wrap')!);

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(mockStoreSet).not.toHaveBeenCalled();
  });

  it('is done for good on "Continue"', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(mockStoreSet).toHaveBeenCalledTimes(1);
    expect(mockStoreSet).toHaveBeenCalledWith('legacyTabWelcome', 'done');
  });

  it('opens the blog in the browser and stays open', () => {
    mockBlogUrl = BLOG_URL;
    setup();

    const link = screen.getByRole('link', { name: 'Read more on the blog' });
    expect(link).toHaveAttribute('href', BLOG_URL);
    expect(link).toHaveAttribute('target', '_blank');
    fireEvent.click(link);
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(mockStoreSet).not.toHaveBeenCalled();
  });

  it('hides the blog line without a link', () => {
    mockBlogUrl = undefined;
    setup();
    expect(screen.queryByText('Read more on the blog')).not.toBeInTheDocument();
  });
});
