import { render, screen } from '@testing-library/react';

import {
  BackupWalletWeb3Auth,
  Web3AuthCaption,
} from '../../../../../components/SetupPage/Create/SetupBackupSigner/BackupWalletWeb3Auth';
import { COLOR } from '../../../../../constants/colors';

jest.mock('../../../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../../../hooks/useElectronApi', () => ({
  useElectronApi: () => ({ termsAndConditionsWindow: { show: jest.fn() } }),
}));

jest.mock('../../../../../hooks/useSetup', () => ({
  useSetup: () => ({ goto: jest.fn() }),
}));

jest.mock(
  '../../../../../components/SetupPage/Create/SetupBackupSigner/useWeb3AuthBackupWallet',
  () => ({
    useWeb3AuthBackupWallet: () => ({ openWeb3AuthModel: jest.fn() }),
  }),
);

const renderCaption = (isBelowCard?: boolean) => {
  const { container } = render(<Web3AuthCaption isBelowCard={isBelowCard} />);
  return {
    text: screen.getByText(/authentication service is provided by Web3Auth/),
    lead: screen.getByText('Set Up with'),
    icons: Array.from(container.querySelectorAll('svg')),
  };
};

describe('Web3AuthCaption', () => {
  describe('under the card (row 210c)', () => {
    it('sets the text in the tertiary colour without the secondary type or top margin', () => {
      const { text } = renderCaption(true);
      expect(text).toHaveClass('text-sm', 'text-neutral-tertiary');
      expect(text).not.toHaveClass('ant-typography-secondary');
      expect(text).not.toHaveClass('mt-16');
    });

    it('sets "Set Up with" at weight 500', () => {
      expect(renderCaption(true).lead).toHaveClass('font-weight-500');
    });

    it('draws 16 px icons in the tertiary colour', () => {
      const { icons } = renderCaption(true);
      expect(icons).toHaveLength(2);
      icons.forEach((icon) => {
        expect(icon).toHaveAttribute('width', '16');
        expect(icon).toHaveAttribute('height', '16');
        expect(icon).toHaveAttribute('fill', COLOR.TEXT_NEUTRAL_TERTIARY);
      });
    });
  });

  describe('inside the card (default)', () => {
    it('keeps the secondary text with a 16 px top margin', () => {
      const { text } = renderCaption();
      expect(text).toHaveClass('text-sm', 'mt-16', 'ant-typography-secondary');
      expect(text).not.toHaveClass('text-neutral-tertiary');
    });

    it('keeps "Set Up with" at the default weight', () => {
      expect(renderCaption().lead).not.toHaveClass('font-weight-500');
    });

    it('keeps the icons at their default size in GRAY_2', () => {
      const { icons } = renderCaption();
      expect(icons).toHaveLength(2);
      icons.forEach((icon) => {
        expect(icon).toHaveAttribute('width', '1em');
        expect(icon).toHaveAttribute('fill', COLOR.GRAY_2);
      });
    });
  });
});

describe('BackupWalletWeb3Auth caption (row 210c)', () => {
  const captionText = /authentication service is provided by Web3Auth/;

  it('leaves the caption out when the screen shows it below the card', () => {
    render(
      <BackupWalletWeb3Auth
        onSetUpManuallyClick={jest.fn()}
        hasCaption={false}
      />,
    );
    expect(screen.queryByText(captionText)).not.toBeInTheDocument();
  });

  it('keeps the caption by default for the Settings backup wallet screens', () => {
    render(<BackupWalletWeb3Auth onSetUpManuallyClick={jest.fn()} />);
    expect(screen.getByText(captionText)).toBeInTheDocument();
  });
});
