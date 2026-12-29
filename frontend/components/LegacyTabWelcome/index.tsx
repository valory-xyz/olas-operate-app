import { Button } from 'antd';
import Image from 'next/image';
import styled from 'styled-components';

import {
  MEDIUM_MODAL_PADDING,
  Modal,
  MODAL_BORDER_RADIUS,
} from '@/components/ui';
import { COLOR, LEGACY_TAB_BLOG_URL } from '@/constants';
import { useLegacyTabWelcome } from '@/hooks/useLegacyTabWelcome';

/** Reaches the window's edges, over the modal's own padding. */
const Illustration = styled.div`
  width: calc(100% + ${2 * MEDIUM_MODAL_PADDING}px);
  margin: -${MEDIUM_MODAL_PADDING}px -${MEDIUM_MODAL_PADDING}px 0;
  border-radius: ${MODAL_BORDER_RADIUS}px ${MODAL_BORDER_RADIUS}px 0 0;
  background: ${COLOR.PURPLE_LIGHT_3};
  overflow: hidden;

  img {
    display: block;
    width: 100%;
    height: auto;
  }
`;

export const LegacyTabWelcome = () => {
  const { isOpen, complete } = useLegacyTabWelcome();

  if (!isOpen) return null;

  return (
    // No `onCancel`: the user can dismiss it only with "Continue", which records it as done.
    <Modal
      open
      size="medium"
      align="flex-start"
      header={
        <Illustration>
          <Image
            src="/legacy-tab-welcome.png"
            alt="Current and Legacy tabs, with Connect in the Current tab"
            width={458}
            height={268}
          />
        </Illustration>
      }
      title="Legacy Agents Have Their Own Tab"
      description="Pearl is moving to one general agent for onchain work. Connect agents are now shown separately, and your other agents are in the Legacy tab."
      action={
        <>
          {LEGACY_TAB_BLOG_URL && (
            <a
              href={LEGACY_TAB_BLOG_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8"
            >
              Read more on the blog
            </a>
          )}
          <Button
            type="primary"
            size="large"
            block
            className="mt-32"
            onClick={complete}
          >
            Continue
          </Button>
        </>
      }
    />
  );
};
