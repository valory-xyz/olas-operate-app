import type * as LaunchConfig from '../../../electron/utils/launchConfig';

const { createLaunchToken, buildLaunchConfig, writeLaunchConfig } =
  jest.requireActual<typeof LaunchConfig>(
    '../../../electron/utils/launchConfig',
  );

describe('createLaunchToken', () => {
  it('is 32 random bytes as URL-safe base64 (43 chars)', () => {
    const token = createLaunchToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('is different on every launch', () => {
    expect(createLaunchToken()).not.toBe(createLaunchToken());
  });
});

describe('buildLaunchConfig', () => {
  it.each([3000, 3017])(
    'uses the chosen Next port %i as the origin',
    (port) => {
      expect(buildLaunchConfig('t', port)).toEqual({
        token: 't',
        allowed_origin: `http://localhost:${port}`,
      });
    },
  );
});

describe('writeLaunchConfig', () => {
  it('writes one JSON line to stdin and ends it', () => {
    const daemon = { stdin: { write: jest.fn(), end: jest.fn() } };
    const config = buildLaunchConfig('tok', 3000);

    writeLaunchConfig(daemon as never, config);

    expect(daemon.stdin.write).toHaveBeenCalledTimes(1);
    const line = daemon.stdin.write.mock.calls[0][0] as string;
    expect(line.endsWith('\n')).toBe(true);
    expect(line.slice(0, -1)).not.toContain('\n');
    expect(JSON.parse(line)).toEqual(config);
    expect(daemon.stdin.end).toHaveBeenCalledTimes(1);
  });
});
