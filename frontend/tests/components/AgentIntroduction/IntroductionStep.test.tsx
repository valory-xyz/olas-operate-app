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
});
