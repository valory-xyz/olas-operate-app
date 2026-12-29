import { Button } from 'antd';
import Image from 'next/image';
import styled from 'styled-components';

import { Modal } from '@/components/ui';
import { COLOR, LEGACY_TAB_BLOG_URL } from '@/constants';
import { useLegacyTabWelcome } from '@/hooks/useLegacyTabWelcome';

const MODAL_PADDING = 32;

/** Reaches the window's edges, over the modal's own padding. */
const Illustration = styled.div`
  width: calc(100% + ${2 * MODAL_PADDING}px);
  margin: -${MODAL_PADDING}px -${MODAL_PADDING}px 0;
  border-radius: 12px 12px 0 0;
  background: ${COLOR.PURPLE_LIGHT_3};
  overflow: hidden;

  img {
    display: block;
    width: 100%;
    height: auto;
  }
`;

const BlogLink = styled.a`
  margin-top: 8px;
  color: ${COLOR.PURPLE};
`;

/** "Legacy Agents Have Their Own Tab" — shown once; see the hook. */
export const LegacyTabWelcome = () => {
  const { isOpen, complete } = useLegacyTabWelcome();

  if (!isOpen) return null;

  return (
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
      // Closed only by "Continue", so it is never closed without being marked as done.
      maskClosable={false}
      keyboard={false}
      action={
        <>
          {LEGACY_TAB_BLOG_URL && (
            <BlogLink
              href={LEGACY_TAB_BLOG_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Read more on the blog
            </BlogLink>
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
