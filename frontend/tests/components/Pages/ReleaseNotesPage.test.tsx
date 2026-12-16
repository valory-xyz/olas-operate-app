import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { ReleaseNotesPage } from '@/components/Pages/ReleaseNotesPage';
import { ACTIVE_AGENTS } from '@/config/agents';
import {
  AgentMap,
  AgentType,
  GITHUB_API_RELEASES,
  IPFS_GATEWAY_URL,
} from '@/constants';
import {
  AGENT_UI_RELEASES,
  SERVICE_TEMPLATES,
} from '@/constants/serviceTemplates';

import { makeService } from '../../helpers/factories';
import {
  boxShadowsOf,
  CARD_LARGE_SHADOW,
  styledRulesOf,
} from '../../helpers/styledRules';

const mockGoto = jest.fn();
const mockGetAppVersion = jest.fn();
let mockServices: ReturnType<typeof makeService>[] | undefined;

// The page imports from the '@/hooks' barrel; jest.mock resolves via the
// relative path (matching the convention in sibling component suites).
jest.mock('../../../hooks', () => ({
  useElectronApi: () => ({ getAppVersion: mockGetAppVersion }),
  usePageState: () => ({ goto: mockGoto }),
  useServices: () => ({ services: mockServices }),
}));

// Pearl embeds agent icons via next/image; the page logic under test does not
// depend on them, so render nothing to avoid the no-img-element lint rule.
jest.mock('next/image', () => ({
  __esModule: true,
  default: () => null,
}));

const APP_VERSION = '1.2.3';
const PEARL_RELEASE_URL = `${GITHUB_API_RELEASES}/tag/v${APP_VERSION}`;

/** Expected row data for every active agent, derived from the real configs. */
const EXPECTED_AGENTS = ACTIVE_AGENTS.map(([agentType, config]) => {
  const template = SERVICE_TEMPLATES.find((t) => t.agentType === agentType);
  if (!template) throw new Error(`No service template for ${agentType}`);
  const ui = AGENT_UI_RELEASES[agentType];
  if (!ui) throw new Error(`No agent UI release for ${agentType}`);
  const { owner, name, version } = template.agent_release.repository;
  return {
    agentType,
    displayName: config.displayName,
    service: makeService({
      service_public_id: config.servicePublicId,
      home_chain: config.middlewareHomeChainId,
    }),
    hashUrl: `${IPFS_GATEWAY_URL}${template.hash}`,
    agentUrl: `https://github.com/${owner}/${name}/releases/tag/${version}`,
    uiUrl: `https://github.com/${ui.owner}/${ui.name}/releases/tag/${ui.version}`,
  };
});

const hrefsOf = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('a')).map((a) =>
    a.getAttribute('href'),
  );

describe('ReleaseNotesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockServices = undefined;
    mockGetAppVersion.mockResolvedValue(APP_VERSION);
  });

  describe('AGENT_UI_RELEASES mapping', () => {
    it('sources every non-PettAi agent UI from agent-ui-monorepo', () => {
      (Object.keys(AGENT_UI_RELEASES) as AgentType[])
        .filter((agentType) => agentType !== AgentMap.PettAi)
        .forEach((agentType) =>
          expect(AGENT_UI_RELEASES[agentType]?.name).toBe('agent-ui-monorepo'),
        );
    });

    it('sources the PettAi UI from its own pettai-agent repo', () => {
      expect(AGENT_UI_RELEASES[AgentMap.PettAi]).toEqual({
        owner: 'valory-xyz',
        name: 'pettai-agent',
        version: 'v0.1.11',
      });
    });
  });

  it('gives the card the large card shadow (row 31a)', async () => {
    const { container } = render(<ReleaseNotesPage />);
    await screen.findByRole('link', { name: `v${APP_VERSION}` });

    const card = container.querySelector('.ant-card') as HTMLElement;
    expect(boxShadowsOf(card)).toContain(CARD_LARGE_SHADOW);
  });

  it('renders the Pearl row with the app version and no agent rows', async () => {
    const { container } = render(<ReleaseNotesPage />);

    const pearlLink = await screen.findByRole('link', {
      name: `v${APP_VERSION}`,
    });
    expect(pearlLink).toHaveAttribute('href', PEARL_RELEASE_URL);
    expect(screen.getByText('Pearl')).toBeInTheDocument();

    // Only the Pearl release link is present when no services are configured.
    expect(hrefsOf(container)).toEqual([PEARL_RELEASE_URL]);
    expect(screen.queryByText('Agent UI')).not.toBeInTheDocument();
  });

  it('rounds the one-line release-notes tooltip to 10 px (row 17d)', async () => {
    render(<ReleaseNotesPage />);
    fireEvent.mouseEnter(
      await screen.findByRole('link', { name: `v${APP_VERSION}` }),
    );

    await waitFor(() =>
      expect(document.querySelector('.ant-tooltip-inner')).toHaveStyle({
        borderRadius: '10px',
      }),
    );
    expect(document.querySelector('.ant-tooltip-inner')).toHaveTextContent(
      'View release notes',
    );
  });

  it('does not use the preset purple tag for the version badge (row 30d)', async () => {
    render(<ReleaseNotesPage />);
    const versionText = await screen.findByText(`v${APP_VERSION}`);

    const tag = versionText.closest('.ant-tag');
    expect(tag).not.toBeNull();
    expect(tag).not.toHaveClass('ant-tag-purple');
  });

  it('draws the version tag in brand purple on the lightest purple (row 30d)', async () => {
    render(<ReleaseNotesPage />);
    const tag = (await screen.findByText(`v${APP_VERSION}`)).closest(
      '.ant-tag',
    ) as HTMLElement;

    // jsdom lets antd's own tag colours win, so read the rules the page wrote.
    expect(styledRulesOf(tag)).toContain('background:#F5EDFC;');
    expect(styledRulesOf(tag)).toContain('color:#7E22CE;');
  });

  it('insets the version tag 6 px from its edge (row 67b)', async () => {
    render(<ReleaseNotesPage />);
    const tag = (await screen.findByText(`v${APP_VERSION}`)).closest(
      '.ant-tag',
    ) as HTMLElement;

    expect(styledRulesOf(tag)).toContain('padding:1px 5px');
  });

  it('renders an agent and an agent-UI badge for every configured agent', async () => {
    mockServices = EXPECTED_AGENTS.map((a) => a.service);

    const { container } = render(<ReleaseNotesPage />);
    await screen.findByText('Pearl');

    EXPECTED_AGENTS.forEach((agent) => {
      expect(screen.getByText(agent.displayName)).toBeInTheDocument();
    });

    // One "Agent" + one "Agent UI" label per configured agent.
    expect(screen.getAllByText('Agent')).toHaveLength(EXPECTED_AGENTS.length);
    expect(screen.getAllByText('Agent UI')).toHaveLength(
      EXPECTED_AGENTS.length,
    );

    // Exact set of links: Pearl + (hash, agent release, UI release) per agent.
    const expectedHrefs = [
      PEARL_RELEASE_URL,
      ...EXPECTED_AGENTS.flatMap((a) => [a.hashUrl, a.agentUrl, a.uiUrl]),
    ];
    expect(hrefsOf(container).sort()).toEqual(expectedHrefs.sort());
  });

  it('only renders rows for agents that have a configured service', async () => {
    const predict = EXPECTED_AGENTS.find(
      (a) => a.agentType === AgentMap.PredictTrader,
    )!;
    mockServices = [predict.service];

    const { container } = render(<ReleaseNotesPage />);
    await screen.findByText('Pearl');

    expect(screen.getByText(predict.displayName)).toBeInTheDocument();
    EXPECTED_AGENTS.filter(
      (a) => a.agentType !== AgentMap.PredictTrader,
    ).forEach((a) =>
      expect(screen.queryByText(a.displayName)).not.toBeInTheDocument(),
    );

    expect(hrefsOf(container).sort()).toEqual(
      [
        PEARL_RELEASE_URL,
        predict.hashUrl,
        predict.agentUrl,
        predict.uiUrl,
      ].sort(),
    );
  });

  it('pads rows 8 px top and bottom and 24 px from the card edges, 48 high (row 96a)', async () => {
    render(<ReleaseNotesPage />);
    const nameCell = (await screen.findByText('Pearl'))
      .parentElement as HTMLElement;
    const versionCell = nameCell.parentElement?.lastElementChild as HTMLElement;

    expect(getComputedStyle(nameCell)).toMatchObject({
      minHeight: '48px',
      boxSizing: 'border-box',
      paddingTop: '8px',
      paddingBottom: '8px',
      paddingLeft: '24px',
    });
    expect(getComputedStyle(versionCell).paddingRight).toBe('24px');
  });

  it('puts 40 px between the columns through cell padding, not a grid gap (row 96b)', async () => {
    mockServices = [EXPECTED_AGENTS[0].service];
    render(<ReleaseNotesPage />);
    const hashCell = (await screen.findByText('Agent hash')).closest('a')
      ?.parentElement as HTMLElement;
    const nameCell = hashCell.previousElementSibling as HTMLElement;
    const versionCell = hashCell.nextElementSibling as HTMLElement;

    expect(getComputedStyle(nameCell).paddingRight).toBe('20px');
    expect(getComputedStyle(hashCell)).toMatchObject({
      paddingLeft: '20px',
      paddingRight: '20px',
    });
    expect(getComputedStyle(versionCell).paddingLeft).toBe('20px');
    expect(getComputedStyle(hashCell.parentElement!.parentElement!).gap).toBe(
      '',
    );
  });

  it('rounds the icon to 6 px and spaces it 16 px from the name (rows 96c, 96d)', async () => {
    render(<ReleaseNotesPage />);
    const nameCell = (await screen.findByText('Pearl'))
      .parentElement as HTMLElement;

    expect(getComputedStyle(nameCell).gap).toBe('16px');
    expect(
      getComputedStyle(nameCell.firstElementChild as HTMLElement).borderRadius,
    ).toBe('6px');
  });

  it('shows Pearl and agent names in regular weight (row 96e)', async () => {
    mockServices = [EXPECTED_AGENTS[0].service];
    render(<ReleaseNotesPage />);

    expect((await screen.findByText('Pearl')).closest('strong')).toBeNull();
    expect(
      screen.getByText(EXPECTED_AGENTS[0].displayName).closest('strong'),
    ).toBeNull();
  });

  it('sets the Agent hash link to 14 / 20 text, a 16 px icon and a 6 px gap (row 96f)', async () => {
    mockServices = [EXPECTED_AGENTS[0].service];
    render(<ReleaseNotesPage />);
    const label = await screen.findByText('Agent hash');
    const anchor = label.closest('a') as HTMLElement;

    expect(label).toHaveClass('text-sm');
    expect(anchor.querySelector('svg')).toHaveAttribute('width', '16');
    expect(getComputedStyle(anchor).gap).toBe('6px');
  });

  it('colours the Agent hash text from its purple link', async () => {
    mockServices = [EXPECTED_AGENTS[0].service];
    render(<ReleaseNotesPage />);
    const label = await screen.findByText('Agent hash');

    expect(label.style.color).toBe('');
    expect(styledRulesOf(label.closest('a') as HTMLElement)).toMatch(
      /\.ant-typography\{color:inherit;/,
    );
  });

  it('gives the version tag a 16 px icon 6 px from the version (row 96g)', async () => {
    render(<ReleaseNotesPage />);
    const tag = (await screen.findByText(`v${APP_VERSION}`)).closest(
      '.ant-tag',
    ) as HTMLElement;

    expect(tag.querySelector('svg')).toHaveAttribute('width', '16');
    expect(getComputedStyle(tag).gap).toBe('6px');
  });
});
