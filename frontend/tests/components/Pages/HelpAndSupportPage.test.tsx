import { render, screen } from '@testing-library/react';
import React from 'react';

import { HelpAndSupport } from '../../../components/Pages/HelpAndSupportPage';
import { SHADOW } from '../../../constants/theme/shadows';
import { styledRulesOf } from '../../helpers/styledRules';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../hooks', () => ({
  useElectronApi: () => ({}),
  usePageState: () => ({ goto: jest.fn() }),
}));

jest.mock('../../../context/SupportModalProvider', () => ({
  useSupportModal: () => ({ toggleSupportModal: jest.fn() }),
}));

jest.mock('../../../components/ExportLogsButton', () => ({
  ExportLogsButton: () => <button>Export logs</button>,
}));

jest.mock('../../../components/ui', () => ({
  CardSection: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  cardStyles: {},
  ElevatedCard: jest.requireActual('../../../components/ui/ElevatedCard')
    .ElevatedCard,
}));

// styled-components drops the space after the commas between shadow layers.
const CARD_LARGE_RULE = `box-shadow:${SHADOW.CARD_LARGE.replace(/\), /g, '),')}`;

const troubleshootingText = () =>
  screen.getByText('Ask for help or export logs for troubleshooting');

describe('HelpAndSupport', () => {
  it('gives both cards the large card shadow (row 204a)', () => {
    const { container } = render(<HelpAndSupport />);

    const cards = Array.from(container.querySelectorAll('.ant-card'));
    expect(cards).toHaveLength(2);
    cards.forEach((card) =>
      expect(styledRulesOf(card)).toContain(CARD_LARGE_RULE),
    );
  });

  it('pads the Troubleshooting card 12px, with 24px on the left (row 205a)', () => {
    render(<HelpAndSupport />);

    expect(troubleshootingText().closest('.ant-card-body')).toHaveStyle({
      padding: '12px 12px 12px 24px',
    });
  });

  it('sets the Troubleshooting label in the default text colour (row 205b)', () => {
    render(<HelpAndSupport />);

    expect(troubleshootingText()).toHaveClass('mb-0', 'text-sm');
    expect(troubleshootingText()).not.toHaveClass('ant-typography-secondary');
  });
});
