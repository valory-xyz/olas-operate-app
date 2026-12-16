import { render, screen } from '@testing-library/react';

import { SetupWelcomeCreate } from '../../../components/SetupPage/SetupWelcomeCreate';
import { COLOR } from '../../../constants/colors';
import { styledRulesOf } from '../../helpers/styledRules';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../hooks', () => ({
  useSetup: () => ({ goto: jest.fn() }),
  useElectronApi: () => ({}),
}));

const ownYourAgentsCard = () =>
  screen.getByText('Own your AI agents').parentElement as HTMLElement;

describe('SetupWelcomeCreate', () => {
  it('sets the greeting in the large size at weight 500 (row 208c)', () => {
    render(<SetupWelcomeCreate />);

    const heading = screen.getByText(/Hi, let.s get you set up!/);
    expect(heading).toHaveClass('text-center', 'text-lg');
    expect(styledRulesOf(heading)).toContain('font-weight:500!important');
  });

  it('rounds the benefits card 12px (row 208d)', () => {
    render(<SetupWelcomeCreate />);

    expect(styledRulesOf(ownYourAgentsCard())).toContain('border-radius:12px');
  });

  it('sets the benefits heading at 16/24 weight 500 (row 208e)', () => {
    render(<SetupWelcomeCreate />);

    const heading = screen.getByText('Own your AI agents');
    expect(heading).toHaveClass('text-center', 'text-base', 'leading-24');
    expect(styledRulesOf(heading)).toContain('font-weight:500!important');
  });

  it('sets the lead line and every benefit in the secondary text colour (row 208f)', () => {
    render(<SetupWelcomeCreate />);

    const texts = [
      screen.getByText('Pearl is designed so that:'),
      screen.getByText(/open-source software/),
      screen.getByText(/self-custodying your agents/),
      screen.getByText(/self-custodying your funds/),
      screen.getByText(/You take responsibility/),
    ];
    texts.forEach((text) => {
      expect(text).toHaveClass('ant-typography-secondary', 'text-sm');
    });
  });

  it('draws each benefit check as an 18px success icon in a 20px box, 6px from the text (row 208g)', () => {
    render(<SetupWelcomeCreate />);

    const icons = Array.from(ownYourAgentsCard().querySelectorAll('svg'));
    expect(icons).toHaveLength(4);
    icons.forEach((icon) => {
      expect(icon).toHaveAttribute('width', '18');
      expect(icon).toHaveAttribute('height', '18');
      expect(icon).toHaveStyle({ color: COLOR.SUCCESS });

      const box = icon.parentElement as HTMLElement;
      const rules = styledRulesOf(box);
      expect(rules).toContain('width:20px');
      expect(rules).toContain('height:20px');
      expect(box.parentElement).toHaveStyle({ gap: '6px' });
    });
  });

  it('puts the terms checkbox 16px under the benefits card, keeping 24px elsewhere (row 208h)', () => {
    render(<SetupWelcomeCreate />);

    const column = ownYourAgentsCard().parentElement as HTMLElement;
    expect(column).toHaveStyle({ gap: '16px' });
    expect(column).toContainElement(screen.getByText(/By downloading/));
    expect(column.parentElement).toHaveStyle({ gap: '24px' });
  });
});
