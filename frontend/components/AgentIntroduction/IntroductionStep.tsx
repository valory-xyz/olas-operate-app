import { Button, Flex, Typography } from 'antd';
import { AnimatePresence, motion } from 'framer-motion';
import Image from 'next/image';
import { ReactNode } from 'react';
import { TbChevronLeft, TbChevronRight } from 'react-icons/tb';
import styled from 'styled-components';

import { IntroductionAnimatedContainer } from './IntroductionAnimatedContainer';

const { Title, Text } = Typography;

const ContentTextRow = styled.div`
  padding-top: 24px;
`;

const NavArea = styled.div`
  padding: 16px 0 24px;
  flex-shrink: 0;
`;

export type IntroductionStepStyles = {
  /** Caps the image height; 'none' lets it follow the picture's own ratio. */
  imageHeight?: number | 'none';
  descPadding?: string;
};

export type OnboardingStep = {
  title?: string;
  desc: string | React.ReactNode;
  imgSrc?: string;
  helper?: string;
  styles?: IntroductionStepStyles;
};

type AnimatedImageProps = {
  imgSrc: string;
  alt: string;
  /** Drops the inline image's baseline gap so the space below it is exact. */
  isBlock?: boolean;
} & Pick<IntroductionStepStyles, 'imageHeight'>;
const AnimatedImage = ({
  imgSrc,
  alt,
  imageHeight,
  isBlock,
}: AnimatedImageProps) => (
  <AnimatePresence mode="wait">
    <motion.div
      key={imgSrc}
      initial={{ opacity: 0, x: 10, scale: 0.99 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -10, scale: 0.99 }}
      transition={{
        opacity: { duration: 0.1 },
        scale: { duration: 0.1 },
        duration: 0.1,
      }}
    >
      <Image
        src={imgSrc}
        alt={alt}
        loading="lazy"
        width={0}
        height={0}
        sizes="100vw"
        // Scale to the container width at the image's natural aspect ratio so
        // the whole artwork shows — it has labels at the edges, so a fixed
        // height + `cover` clipped them whenever the box was narrower than the
        // image's aspect ratio (e.g. the 460px About Agent modal). `imageHeight`
        // caps the height on wide containers; `contain` only letterboxes if that
        // cap engages.
        style={{
          display: isBlock ? 'block' : undefined,
          width: '100%',
          height: 'auto',
          maxHeight: imageHeight ?? 416,
          objectFit: 'contain',
        }}
      />
    </motion.div>
  </AnimatePresence>
);

const Content = ({ title, desc, helper }: OnboardingStep) => (
  <IntroductionAnimatedContainer>
    <Flex vertical gap={8}>
      {title && (
        <Title level={5} className="m-0">
          {title}
        </Title>
      )}
      <Text className="text-neutral-secondary">{desc}</Text>
      {helper && (
        <Text type="secondary" className="text-sm">
          {helper}
        </Text>
      )}
    </Flex>
  </IntroductionAnimatedContainer>
);

type IntroductionProps = OnboardingStep & {
  onPrev: (() => void) | undefined;
  onNext: (() => void) | undefined;
  renderFundingRequirements?: (desc: OnboardingStep['desc']) => ReactNode;
  renderDot?: () => ReactNode;
  renderAgentSelection?: () => ReactNode;
  styles?: IntroductionStepStyles;
  /**
   * When true, the step fills its parent's height and pins the slide-nav +
   * agent-selection block to the bottom, leaving the flexible space between it
   * and the (top-aligned) content blank. Used in the onboarding right panel.
   */
  fillHeight?: boolean;
};

/**
 * To display the introduction step of the onboarding process.
 */
export const IntroductionStep = ({
  title,
  desc,
  imgSrc,
  helper,
  onPrev,
  onNext,
  renderDot,
  renderFundingRequirements,
  renderAgentSelection,
  styles: { imageHeight, descPadding } = {},
  fillHeight = false,
}: IntroductionProps) => {
  const isFundingDetailsStep = !title && !imgSrc;

  const media = isFundingDetailsStep ? (
    renderFundingRequirements?.(desc)
  ) : (
    <AnimatedImage
      imgSrc={`/${imgSrc}.png`}
      alt={title ?? ''}
      imageHeight={imageHeight}
      isBlock={!fillHeight}
    />
  );

  const contentText = isFundingDetailsStep ? null : (
    <div style={{ padding: descPadding ?? '0px 24px', overflow: 'hidden' }}>
      <Content title={title} desc={desc} helper={helper} />
    </div>
  );

  const navAndSelection = (
    <Flex
      vertical
      gap={isFundingDetailsStep ? 24 : 16}
      align="center"
      style={{ padding: '0px 24px' }}
    >
      <Flex gap={16} align="center">
        <Button
          onClick={onPrev}
          disabled={!onPrev}
          aria-label="Previous"
          icon={<TbChevronLeft size={20} />}
        />
        {renderDot && (
          <Flex gap={8} align="center">
            {renderDot()}
          </Flex>
        )}
        <Button
          onClick={onNext}
          disabled={!onNext}
          aria-label="Next"
          icon={<TbChevronRight size={20} />}
        />
      </Flex>

      {renderAgentSelection ? renderAgentSelection() : null}
    </Flex>
  );

  // Onboarding right panel: content on top, nav + selection pinned to bottom,
  // flexible blank space in between.
  if (fillHeight) {
    return (
      <div
        style={{
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
        }}
      >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            // Clip the horizontal slide-transition so it doesn't briefly show a
            // horizontal scrollbar while switching between slides.
            overflowX: 'hidden',
          }}
        >
          {media}
          {contentText && <ContentTextRow>{contentText}</ContentTextRow>}
        </div>
        <NavArea>{navAndSelection}</NavArea>
      </div>
    );
  }

  return (
    <div style={{ overflow: 'hidden' }}>
      {media}

      <div className="pt-24">
        <Flex vertical gap={24}>
          {contentText}
          {navAndSelection}
        </Flex>
      </div>
    </div>
  );
};
