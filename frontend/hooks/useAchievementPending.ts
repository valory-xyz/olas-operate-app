import { REACT_QUERY_KEYS } from '@/constants';

import { useQueryCacheFlag } from './useQueryCacheFlag';

/** Whether AchievementModal has an achievement pending, published through the query cache. */
export const useAchievementPending = () => {
  const [isAchievementPending, setAchievementPending] = useQueryCacheFlag(
    REACT_QUERY_KEYS.ACHIEVEMENT_PENDING_KEY,
  );

  return { isAchievementPending, setAchievementPending };
};
