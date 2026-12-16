import React from 'react';

/** Exposes `wide` as `data-wide` so suites can assert the roomier alert padding. */
export const alertMock = ({
  message,
  wide,
  className,
}: {
  message: React.ReactNode;
  wide?: boolean;
  className?: string;
}) => (
  <div
    data-testid="alert"
    data-wide={wide ? 'true' : undefined}
    className={className}
  >
    {message}
  </div>
);
