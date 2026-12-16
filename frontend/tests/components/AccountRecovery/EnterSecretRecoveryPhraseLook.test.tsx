import { fireEvent, render, screen } from '@testing-library/react';

import { EnterSecretRecoveryPhrase } from '../../../components/AccountRecovery/components/EnterSecretRecoveryPhrase';
import { COLOR } from '../../../constants';
import { styledRulesOf } from '../../helpers/styledRules';

// Keeps the real styled-components so the rules it writes can be read back.

jest.mock(
  '../../../components/AccountRecovery/AccountRecoveryProvider',
  () => ({
    useAccountRecoveryContext: () => ({
      srpError: undefined,
      setSrpError: jest.fn(),
      setSrpMnemonic: jest.fn(),
      onNext: jest.fn(),
      onPrev: jest.fn(),
    }),
  }),
);

jest.mock('../../../components/ui', () => ({
  Alert: () => null,
  BackButton: () => null,
  CardFlex: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

describe('EnterSecretRecoveryPhrase look', () => {
  it('colours the word numbers tertiary on empty and filled inputs (row 187h)', () => {
    render(<EnterSecretRecoveryPhrase />);
    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'abandon' },
    });

    const colour = `color:${COLOR.TEXT_NEUTRAL_TERTIARY};`;
    expect(styledRulesOf(screen.getByText('1.'))).toContain(colour);
    expect(styledRulesOf(screen.getByText('2.'))).toContain(colour);
  });
});
