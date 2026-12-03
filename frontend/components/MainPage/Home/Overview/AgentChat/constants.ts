import { AgentMap, AgentType } from '@/constants';

const PREDICTION_QUESTIONS = [
  'What can you do?',
  'Why did you place your last trade?',
  "What's my current configuration?",
  "What's my daily activity target?",
];

const DEFI_QUESTIONS = [
  'What can you do?',
  'Why did you choose your current pool?',
  "What's my current configuration?",
  "What's my daily activity target?",
];

const CONNECT_QUESTIONS = [
  'What can you do?',
  'What did you do today?',
  "What's in my wallet?",
  'How long do you run?',
];

export const SUGGESTED_QUESTIONS: Partial<Record<AgentType, string[]>> = {
  [AgentMap.Connect]: CONNECT_QUESTIONS,
  [AgentMap.PredictTrader]: PREDICTION_QUESTIONS,
  [AgentMap.Polystrat]: PREDICTION_QUESTIONS,
  [AgentMap.Optimus]: DEFI_QUESTIONS,
  [AgentMap.Basius]: DEFI_QUESTIONS,
};

export const CHAT_COPY = {
  placeholder: 'Ask your agent or give it guidance...',
  startingPlaceholder: "Your agent is starting. You can chat once it's ready.",
  emptyTitle: 'Ask your agent anything',
  messagesOnly: 'Messages only',
  busy: 'Your agent is still thinking. Send your message after it answers.',
  failed: "Couldn't get an answer.",
  noFunds: 'Not enough funds to send this message.',
  unsaved: "Your agent acted on this, but couldn't save its reply.",
  cancelledUnsaved: "Cancelled, but your agent couldn't save its reply.",
  stillActing:
    'Started, but it is taking a while. Check your coding tool before asking again.',
  tryAgain: 'Try again',
  dismiss: 'Dismiss',
  startToChat: 'Start the agent to chat',
  thinking: 'Thinking...',
  stillThinking: 'Still thinking...',
  standby: 'Standby until the next epoch',
  noMarketsStandby: 'Agent is in standby until the next epoch',
  noMarketsStandbyTooltip:
    'No markets are left to trade in this epoch. If you keep the agent running, it collects winnings and tries again at the start of the next epoch.',
  loading: 'Agent is loading',
  notRunning: 'Agent is not running',
  running: 'Agent is running',
  connectReady: 'Ready. Start a session from Profile or ask me here.',
  connectWorkingIn: (tool: string) => `Working in ${tool}...`,
  connectWorking: 'Working in your coding tool...',
  agentSettings: 'Agent settings',
  minutesPerRun: 'Minutes per run',
  codingTool: 'Coding tool',
  minutes: (minutes: number) => `${minutes} min`,
  changeInProfile: 'Change in Profile',
  settingsUnavailable: "Couldn't load the settings.",
  settingsLoading: 'Loading the settings...',
  activityRewards: 'Activity rewards',
  dailyActivityTarget: 'Daily activity target',
  earned: 'earned',
  notEarned: 'not earned yet',
  reached: 'reached',
  notReached: 'not reached yet',
  targetHint: 'To see or change the target, ask your agent.',
  feedError: "Couldn't load the agent's activity.",
  olderError: "Couldn't load earlier activity.",
} as const;
