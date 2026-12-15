export const PAGES = {
  Setup: 'Setup',
  Main: 'Main',
  AgentStaking: 'AgentStaking',
  Settings: 'Settings',
  HelpAndSupport: 'HelpAndSupport',
  ReleaseNotes: 'ReleaseNotes',
  PearlWallet: 'PearlWallet',
  AgentWallet: 'AgentWallet',
  UpdateAgentTemplate: 'UpdateAgentTemplate',
  SelectStaking: 'SelectStaking',
  ConfirmSwitch: 'ConfirmSwitch',
  DepositOlasForStaking: 'DepositOlasForStaking',
  FundPearlWallet: 'FundPearlWallet',
} as const;

export type Pages = (typeof PAGES)[keyof typeof PAGES];

/** Next routes Pearl opens in its own child windows rather than in the main window. */
export const POPUP_ROUTES = {
  OnRamp: '/onramp',
  Web3Auth: '/web3auth',
  Web3AuthSwapOwner: '/web3auth-swap-owner',
} as const;

export const isPopupRoute = (pathname: string) =>
  (Object.values(POPUP_ROUTES) as string[]).includes(pathname);
