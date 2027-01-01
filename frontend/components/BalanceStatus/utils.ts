/** The last read in the user's own time zone, e.g. "Jul 7, 2:02 PM". */
export const formatReadTime = (readAt: number | null) =>
  new Date(readAt ?? 0).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
