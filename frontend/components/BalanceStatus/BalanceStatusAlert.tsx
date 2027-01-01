import { useEffect, useState } from 'react';
import styled from 'styled-components';

import { Alert, LoadingSpinner } from '@/components/ui';
import { BalanceStatus } from '@/hooks';
import { formatToShortDateTime } from '@/utils/time';

const UPDATED_MS = 2000;
const CLOSING_MS = 300;

const Collapsible = styled.div<{ $isClosing: boolean }>`
  display: grid;
  grid-template-rows: ${({ $isClosing }) => ($isClosing ? '0fr' : '1fr')};
  opacity: ${({ $isClosing }) => ($isClosing ? 0 : 1)};
  transition:
    grid-template-rows ${CLOSING_MS}ms,
    opacity ${CLOSING_MS}ms;

  > div {
    min-height: 0;
    overflow: hidden;
  }
`;

// Part of the height that closes, so the content below moves up smoothly.
const Spaced = styled.div`
  padding-bottom: 16px;
`;

type UpdatedNotice = 'hidden' | 'shown' | 'closing';

/** Shows "Balances updated" for a moment once an alert is no longer needed. */
const useUpdatedNotice = (status: BalanceStatus['status'] | null) => {
  const [lastStatus, setLastStatus] = useState(status);
  const [notice, setNotice] = useState<UpdatedNotice>('hidden');

  if (status !== lastStatus) {
    setLastStatus(status);
    setNotice(status === 'fresh' && lastStatus ? 'shown' : 'hidden');
  }

  useEffect(() => {
    if (notice === 'hidden') return;
    const timer = setTimeout(
      () => setNotice(notice === 'shown' ? 'closing' : 'hidden'),
      notice === 'shown' ? UPDATED_MS : CLOSING_MS,
    );
    return () => clearTimeout(timer);
  }, [notice]);

  return notice;
};

type BalanceStatusAlertProps = {
  balance: BalanceStatus;
  centered?: boolean;
};

/** Says that the balances below are unknown or old. Mount one per chain. */
export const BalanceStatusAlert = ({
  balance: { status, readAt, isLoading },
  centered,
}: BalanceStatusAlertProps) => {
  const isFirstRead = isLoading && status === 'never_read';
  const notice = useUpdatedNotice(isFirstRead ? null : status);

  if (isFirstRead) return null;
  if (status === 'fresh' && notice === 'hidden') return null;

  return (
    <Collapsible $isClosing={notice === 'closing'}>
      <div>
        <Spaced>
          {status === 'never_read' && (
            <Alert
              type="warning"
              showIcon
              centered={centered}
              className="text-sm"
              message="Couldn’t load your balances. Check your connection."
            />
          )}
          {status === 'old' && (
            <Alert
              type="info"
              showIcon
              centered={centered}
              className="text-sm"
              customIcon={<LoadingSpinner size={16} color="currentColor" />}
              message={`Pearl is updating your balances. The amounts below are from ${formatToShortDateTime(readAt, 'local')}.`}
            />
          )}
          {status === 'fresh' && (
            <Alert
              type="success"
              showIcon
              centered={centered}
              className="text-sm"
              message="Balances updated"
            />
          )}
        </Spaced>
      </div>
    </Collapsible>
  );
};
