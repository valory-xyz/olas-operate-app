import React from 'react';

/** Surfaces the alert's type and wide padding, which jsdom can't render. */
export const alertMock = ({
  type,
  message,
  description,
  action,
  wide,
  className,
}: {
  type?: string;
  message: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  wide?: boolean;
  className?: string;
}) => (
  <div
    data-testid="alert"
    data-type={type}
    data-wide={wide ? 'true' : undefined}
    className={className}
  >
    {message}
    {description}
    {action}
  </div>
);
