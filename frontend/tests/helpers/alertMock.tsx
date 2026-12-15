import React from 'react';

/**
 * Shared jest mock for the `@/components/ui` `Alert`. It keeps `wide` visible
 * as `data-wide="true"` so suites can pin the padding of alerts with a title.
 *
 * Usage:
 *
 *   jest.mock('../../components/ui', () => ({
 *     Alert: jest.requireActual('../helpers/alertMock').alertMock,
 *   }));
 */
export const alertMock = ({
  message,
  wide,
}: {
  message: React.ReactNode;
  wide?: boolean;
}) => (
  <div data-testid="alert" data-wide={wide ? 'true' : undefined}>
    {message}
  </div>
);
