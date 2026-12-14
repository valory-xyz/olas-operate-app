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

/** Runs the last window's navigation guards on `url`; true when it was blocked. */
const lastWindowBlocks = (url: string) => {
  const { webContents } = BrowserWindow.mock.results.at(-1).value;
  const handlers = Object.fromEntries(webContents.on.mock.calls);
  return ['will-navigate', 'will-redirect'].map((eventName) => {
    const event = { preventDefault: jest.fn() };
    handlers[eventName](event, url);
    return event.preventDefault.mock.calls.length > 0;
  });
};

describe('popup partitions', () => {
  beforeEach(() => BrowserWindow.mockClear());

  it('web3auth window uses its own partition', () => {
    const { handleWeb3AuthWindowShow } = jest.requireActual<typeof Web3Auth>(
      `${WINDOWS}/web3auth`,
    );
    handleWeb3AuthWindowShow('http://localhost:3000');
    expect(partitionOfLastWindow()).toBe('web3auth');
    expect(lastWindowBlocks('http://localhost:3001/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);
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
    expect(lastWindowBlocks('https://evil.example/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);
  });

  it('terms partition', () => {
    const { handleTermsAndConditionsWindowShow } = jest.requireActual<
      typeof Terms
    >(`${WINDOWS}/termsAndConditions`);
    handleTermsAndConditionsWindowShow(undefined);
    expect(partitionOfLastWindow()).toBe('terms');
    expect(lastWindowBlocks('https://example.com/')).toEqual([true, true]);
    expect(lastWindowBlocks('https://olas.network/pearl-terms')).toEqual([
      false,
      false,
    ]);
  });

  it('on-ramp and agent popups in main.js use their own partitions', () => {
    const main = readFileSync(
      join(__dirname, '../../../electron/main.js'),
      'utf8',
    );
    expect(main).toContain('partition: POPUP_PARTITIONS.ONRAMP');
    expect(main).toContain('partition: POPUP_PARTITIONS.AGENT_POPUP');
  });

  it('main and on-ramp windows in main.js are guarded to the Next origin', () => {
    const main = readFileSync(
      join(__dirname, '../../../electron/main.js'),
      'utf8',
    );
    expect(main).toMatch(
      /guardNavigation\(mainWindow\.webContents, logger, new URL\(nextUrl\(\)\)\.origin\)/,
    );
    expect(main).toMatch(
      /guardNavigation\(\s*onRampWindow\.webContents,\s*logger,\s*new URL\(nextUrl\(\)\)\.origin,?\s*\)/,
    );
  });

  it('passes the Pearl Signer address from preload to the on-ramp URL', () => {
    const read = (file: string) =>
      readFileSync(join(__dirname, '../../../electron', file), 'utf8');
    expect(read('preload.js')).toMatch(
      /'onramp-window-show',\s*amountToPay,\s*networkName,\s*cryptoCurrencyCode,\s*walletAddress,\s*\)/,
    );
    const main = read('main.js');
    expect(main).toMatch(
      /\(_event, amountToPay, networkName, cryptoCurrencyCode, walletAddress\) => \{[\s\S]*?createOnRampWindow\(\s*amountToPay,\s*networkName,\s*cryptoCurrencyCode,\s*walletAddress,\s*\)/,
    );
    expect(main).toContain(
      "onRampQuery.append('walletAddress', walletAddress);",
    );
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
