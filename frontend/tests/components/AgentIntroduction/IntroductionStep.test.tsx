import { fireEvent, render, screen } from '@testing-library/react';

import { IntroductionStep } from '../../../components/AgentIntroduction/IntroductionStep';

describe('IntroductionStep', () => {
  it('names the previous and next buttons (row 155d)', () => {
    const onPrev = jest.fn();
    const onNext = jest.fn();
    render(
      <IntroductionStep
        title="Step title"
        desc="Step description"
        imgSrc="step"
        onPrev={onPrev}
        onNext={onNext}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  describe('onboarding slide look', () => {
    const renderSlide = (props: { title?: string; imgSrc?: string } = {}) =>
      render(
        <IntroductionStep
          title="Step title"
          desc="Step description"
          imgSrc="step"
          onPrev={undefined}
          onNext={undefined}
          renderFundingRequirements={() => <div>Funding details</div>}
          renderAgentSelection={() => <button>Select Agent</button>}
          fillHeight
          {...props}
        />,
      );
    const navAreaOf = () =>
      screen.getByRole('button', { name: 'Select Agent' }).parentElement;

    it('pads the text block 0 24 px, 24 px below the illustration (row 207f)', () => {
      renderSlide();
      const textBlock = screen
        .getByText('Step description')
        .closest('[style*="overflow"]');
      expect(textBlock).toHaveStyle({ padding: '0px 24px' });
      expect(textBlock?.parentElement).toHaveStyle({ paddingTop: '24px' });
    });

    it('sets the description in secondary text (row 207h)', () => {
      renderSlide();
      expect(screen.getByText('Step description')).toHaveClass(
        'text-neutral-secondary',
      );
    });

    it('pads the bottom action area 16 px above and 24 px below (row 207i)', () => {
      renderSlide();
      expect(navAreaOf()?.parentElement).toHaveStyle({
        paddingTop: '16px',
        paddingBottom: '24px',
      });
    });

    it('puts 16 px between the nav and the button on intro slides, 24 px on the funding slide (row 207j)', () => {
      const { unmount } = renderSlide();
      expect(navAreaOf()).toHaveStyle({ gap: '16px' });
      unmount();

      renderSlide({ title: undefined, imgSrc: undefined });
      expect(navAreaOf()).toHaveStyle({ gap: '24px' });
    });
  });
});
