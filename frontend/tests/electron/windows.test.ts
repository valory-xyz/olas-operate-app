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
    shell: { openExternal: jest.fn().mockResolvedValue(undefined) },
  }),
  { virtual: true },
);
jest.mock('../../../electron/logger', () => ({
  logger: { electron: jest.fn() },
}));

const { BrowserWindow, shell } = jest.requireMock('electron');
const WINDOWS = '../../../electron/windows';
const readElectronSource = (file: string) =>
  readFileSync(join(__dirname, '../../../electron', file), 'utf8');

const partitionOfLastWindow = () =>
  BrowserWindow.mock.calls.at(-1)[0].webPreferences.partition;

/** Runs the last window's will-navigate and will-redirect guards on `url`; one blocked flag per event. */
const lastWindowBlocks = (url: string) => {
  const { webContents } = BrowserWindow.mock.results.at(-1).value;
  const handlers = Object.fromEntries(webContents.on.mock.calls);
  return ['will-navigate', 'will-redirect'].map((eventName) => {
    const event = { preventDefault: jest.fn() };
    handlers[eventName](event, url);
    return event.preventDefault.mock.calls.length > 0;
  });
};

/** Calls the last window's window-open handler with `url`. */
const openFromLastWindow = (url: string) => {
  const { webContents } = BrowserWindow.mock.results.at(-1).value;
  return webContents.setWindowOpenHandler.mock.calls[0][0]({ url });
};

describe('popup partitions', () => {
  beforeEach(() => {
    BrowserWindow.mockClear();
    shell.openExternal.mockClear();
  });

  it('web3auth window uses its own partition', () => {
    const { handleWeb3AuthWindowShow } = jest.requireActual<typeof Web3Auth>(
      `${WINDOWS}/web3auth`,
    );
    handleWeb3AuthWindowShow('http://localhost:3000');
    expect(partitionOfLastWindow()).toBe('web3auth');
    expect(lastWindowBlocks('http://localhost:3001/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);

    const popup = openFromLastWindow('https://accounts.example/oauth');
    expect(popup.action).toBe('allow');
    expect(popup.overrideBrowserWindowOptions.webPreferences).toEqual(
      expect.objectContaining({ partition: 'web3auth', sandbox: true }),
    );
    expect(popup.overrideBrowserWindowOptions.webPreferences.preload).toBe(
      undefined,
    );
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
    expect(
      openFromLastWindow('https://accounts.example/oauth')
        .overrideBrowserWindowOptions.webPreferences,
    ).toEqual(expect.objectContaining({ partition: 'web3auth-swap-owner' }));
    expect(lastWindowBlocks('https://other.example/')).toEqual([true, true]);
    expect(lastWindowBlocks('http://localhost:3000/x')).toEqual([false, false]);
  });

  it('terms partition', () => {
    const { handleTermsAndConditionsWindowShow } = jest.requireActual<
      typeof Terms
    >(`${WINDOWS}/termsAndConditions`);
    handleTermsAndConditionsWindowShow(undefined);
    expect(partitionOfLastWindow()).toBe('terms');

    expect(openFromLastWindow('file:///etc/passwd')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(openFromLastWindow('https://olas.network/faq')).toEqual({
      action: 'deny',
    });
    expect(shell.openExternal).toHaveBeenCalledWith('https://olas.network/faq');
    expect(lastWindowBlocks('https://example.com/')).toEqual([true, true]);
    expect(lastWindowBlocks('https://olas.network/pearl-terms')).toEqual([
      false,
      false,
    ]);
  });

  it('on-ramp and agent popups in main.js use their own partitions', () => {
    const main = readElectronSource('main.js');
    expect(main).toContain('partition: POPUP_PARTITIONS.ONRAMP');
    expect(main).toContain('partition: POPUP_PARTITIONS.AGENT_POPUP');
  });

  it('main and on-ramp windows in main.js are guarded to the Next origin', () => {
    const main = readElectronSource('main.js');
    expect(main).toMatch(
      /guardNavigation\(mainWindow\.webContents, logger, pearlOrigin\(\)\)/,
    );
    expect(main).toMatch(
      /guardNavigation\(onRampWindow\.webContents, logger, pearlOrigin\(\)\)/,
    );
  });

  it('passes the Pearl Signer address from preload to the on-ramp URL', () => {
    expect(readElectronSource('preload.js')).toMatch(
      /'onramp-window-show',\s*amountToPay,\s*networkName,\s*cryptoCurrencyCode,\s*walletAddress,\s*\)/,
    );
    const main = readElectronSource('main.js');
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
      const source = readElectronSource(file);
      expect(source).not.toMatch(/shell\.openExternal\(/);
    });
  });
});
