import { screen } from '@testing-library/react';

// A custom requiredMark makes antd hide its own asterisk and mark the label "optional".
export const expectRequiredMarkAfter = (text: string) => {
  const label = screen.getByText(text).closest('.ant-form-item-label > label');
  expect(label).toHaveClass('ant-form-item-required-mark-optional');
  expect(label).toHaveTextContent(`${text}*`);
};
