import { useEndStoppedConnectRuns } from '@/hooks/useConnectSession';

/** Renders nothing; mounted at the app root so a Connect run ends on any screen. */
export const EndStoppedConnectRuns = () => {
  useEndStoppedConnectRuns();
  return null;
};
