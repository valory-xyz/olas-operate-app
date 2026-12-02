import { useEndStoppedConnectRuns } from '@/hooks/useConnectSession';

/** Renders nothing; mounted at the app root so a Connect run ends whatever screen is open. */
export const EndStoppedConnectRuns = () => {
  useEndStoppedConnectRuns();
  return null;
};
