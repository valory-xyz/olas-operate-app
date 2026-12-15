import React from 'react';

/** Exposes `wide` as `data-wide` so suites can assert the roomier alert padding. */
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
