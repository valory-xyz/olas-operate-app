import { useLegacyTabWelcomeAudience } from '@/hooks/useLegacyTabWelcomeAudience';

/** Renders nothing; exists so the decision runs once at the app root. */
export const LegacyTabWelcomeAudience = () => {
  useLegacyTabWelcomeAudience();
  return null;
};
