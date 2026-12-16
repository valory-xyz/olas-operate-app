import { screen } from '@testing-library/react';

// The label antd renders for a Form.Item, found by the label's own text.
export const formItemLabelOf = (text: string) => {
  const label = screen.getByText(text).closest('.ant-form-item-label > label');
  if (!label) throw new Error(`No form item label for "${text}"`);
  return label;
};

// A custom requiredMark makes antd hide its own asterisk and mark the label "optional".
export const expectRequiredMarkAfter = (text: string) => {
  const label = formItemLabelOf(text);
  expect(label).toHaveClass('ant-form-item-required-mark-optional');
  expect(label).toHaveTextContent(`${text}*`);
};
