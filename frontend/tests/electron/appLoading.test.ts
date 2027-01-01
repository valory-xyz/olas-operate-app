import fs from 'fs';
import path from 'path';

const PAGE = fs.readFileSync(
  path.join(__dirname, '../../../electron/resources/app-loading.html'),
  'utf8',
);
const ASK_SUPPORT =
  'Quit Pearl and open it again. If you see this message again, contact Valory support at support@valory.zendesk.com.';

const openPage = () => {
  const splashApi = {
    onResponse: jest.fn(),
    onStartFailure: jest.fn(),
    sendCheck: jest.fn(),
  };
  // A frame of its own, so the page's script can run once per test.
  const page = document.body.appendChild(document.createElement('iframe'));
  const window = page.contentWindow!;
  Object.assign(window, { splashApi });
  window.document.write(PAGE);
  return {
    sendCheck: splashApi.sendCheck,
    fail: (failure: object) =>
      splashApi.onStartFailure.mock.calls[0][0](failure),
    failure: () => window.document.querySelector<HTMLElement>('#failure')!,
    isShown: (selector: string) =>
      window.getComputedStyle(window.document.querySelector(selector)!)
        .display !== 'none',
  };
};

describe('the loading window', () => {
  it('shows the spinner and starts the launch', () => {
    const { sendCheck, isShown } = openPage();
    expect(sendCheck).toHaveBeenCalledTimes(1);
    expect(isShown('.spinner')).toBe(true);
    expect(isShown('#failure')).toBe(false);
  });

  it.each([
    [
      { code: 'DISK_FULL' },
      'Your disk is full. Free up some space, then quit Pearl and open it again.',
    ],
    [
      { code: 'PORT_IN_USE' },
      'Another program is using port 8765, which Pearl needs. Close that program, then quit Pearl and open it again.',
    ],
    [
      { code: 'FILE_UNREADABLE', file: 'wallets/ethereum.json' },
      `Pearl couldn't read its file wallets/ethereum.json. ${ASK_SUPPORT}`,
    ],
    [
      { code: 'TIMEOUT' },
      `Pearl took longer than 5 minutes to start. ${ASK_SUPPORT}`,
    ],
    [
      { code: 'NEWER_VERSION' },
      'Your Pearl data was last used by a newer version. Install the latest version of Pearl, then open it again.',
    ],
    [
      { code: 'PART_STOPPED' },
      `A part of Pearl stopped before Pearl was ready. ${ASK_SUPPORT}`,
    ],
    [
      { code: 'SOMETHING_NEW' },
      `A part of Pearl stopped before Pearl was ready. ${ASK_SUPPORT}`,
    ],
  ])('says why for %j, without the spinner', (startFailure, text) => {
    const { fail, failure, isShown } = openPage();
    fail(startFailure);
    expect(isShown('.spinner')).toBe(false);
    expect(isShown('#failure')).toBe(true);
    expect(failure().querySelector('h1')!.textContent).toBe(
      "Pearl Couldn't Start",
    );
    expect(failure().querySelector('p')!.textContent).toBe(text);
  });

  it('shows a file name as plain text', () => {
    const { fail, failure } = openPage();
    fail({ code: 'FILE_UNREADABLE', file: '<img src=x>' });
    expect(failure().querySelector('img')).toBeNull();
    expect(failure().textContent).toContain('<img src=x>');
  });
});
