import { readFileSync } from 'fs';
import { join } from 'path';

import type * as Terms from '../../../electron/windows/termsAndConditions';
import type * as Web3Auth from '../../../electron/windows/web3auth';
import type * as SwapOwner from '../../../electron/windows/web3authSwapOwner';

jest.mock('dotenv', () => ({ config: jest.fn() }), { virtual: true });
jest.mock(
  'electron',
  () => ({
    BrowserWindow: jest.fn().mockImplementation(() => ({
      loadURL: jest.fn().mockResolvedValue(undefined),
      on: jest.fn(),
      show: jest.fn(),
      isDestroyed: () => false,
      webContents: { on: jest.fn(), setWindowOpenHandler: jest.fn() },
    })),
    shell: { openExternal: jest.fn() },
  }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const { BrowserWindow } = jest.requireMock('electron');
const WINDOWS = '../../../electron/windows';

const partitionOfLastWindow = () =>
  BrowserWindow.mock.calls.at(-1)[0].webPreferences.partition;

describe('popup partitions', () => {
  beforeEach(() => BrowserWindow.mockClear());

  it('web3auth window uses its own partition', () => {
    const { handleWeb3AuthWindowShow } = jest.requireActual<typeof Web3Auth>(
      `${WINDOWS}/web3auth`,
    );
    handleWeb3AuthWindowShow('http://localhost:3000');
    expect(partitionOfLastWindow()).toBe('web3auth');
  });

  it('web3auth swap-owner window uses its own partition', () => {
    const { handleWeb3AuthSwapOwnerWindowShow } = jest.requireActual<
      typeof SwapOwner
    >(`${WINDOWS}/web3authSwapOwner`);
    handleWeb3AuthSwapOwnerWindowShow('http://localhost:3000', {
      safeAddress: '0x1',
      oldOwnerAddress: '0x2',
      newOwnerAddress: '0x3',
      backupOwnerAddress: '0x4',
      chainId: 100,
    });
    expect(partitionOfLastWindow()).toBe('web3auth-swap-owner');
  });

  it('terms partition', () => {
    const { handleTermsAndConditionsWindowShow } = jest.requireActual<
      typeof Terms
    >(`${WINDOWS}/termsAndConditions`);
    handleTermsAndConditionsWindowShow(undefined);
    expect(partitionOfLastWindow()).toBe('terms');
  });

  it('on-ramp and agent popups in main.js use their own partitions', () => {
    const main = readFileSync(
      join(__dirname, '../../../electron/main.js'),
      'utf8',
    );
    expect(main).toContain('partition: POPUP_PARTITIONS.ONRAMP');
    expect(main).toContain('partition: POPUP_PARTITIONS.AGENT_POPUP');
  });

  it('every window opens outside links only through the scheme filter', () => {
    const files = [
      'main.js',
      'windows/termsAndConditions.js',
      'windows/web3auth.js',
      'windows/web3authSwapOwner.js',
    ];
    files.forEach((file) => {
      const source = readFileSync(
        join(__dirname, '../../../electron', file),
        'utf8',
      );
      expect(source).not.toMatch(/shell\.openExternal\(/);
    });
  });
});
