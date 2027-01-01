import { InputNumber, InputNumberProps } from 'antd';
import { ClipboardEvent, DragEvent, KeyboardEvent } from 'react';

import { parsePastedAmount, parseTypedAmount } from '@/utils/amountInput';

/** Changes the text the way typing does, so antd handles it as user input. */
const replaceText = (
  input: HTMLInputElement,
  text: string,
  start: number,
  end: number,
) => {
  input.setRangeText(text, start, end, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

const allowOnlyNumbers =
  (maxValue?: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    const isCopy = (e.ctrlKey || e.metaKey) && e.key === 'c';
    const isPaste = (e.ctrlKey || e.metaKey) && e.key === 'v';
    const isCut = (e.ctrlKey || e.metaKey) && e.key === 'x';
    const isSelectAll = (e.ctrlKey || e.metaKey) && e.key === 'a';

    if (
      !/[0-9]/.test(e.key) &&
      e.key !== 'Backspace' &&
      e.key !== 'Delete' &&
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowRight' &&
      e.key !== 'Tab' &&
      e.key !== '.' &&
      e.key !== ',' &&
      !isCopy &&
      !isPaste &&
      !isCut &&
      !isSelectAll
    ) {
      e.preventDefault();
      return;
    }

    const input = e.currentTarget;
    const { value } = input;
    const selectionStart = input.selectionStart ?? value.length;
    const selectionEnd = input.selectionEnd ?? value.length;

    if (e.key === '.' || e.key === ',') {
      const unselected =
        value.slice(0, selectionStart) + value.slice(selectionEnd);
      // Prevent more than one decimal point
      if (unselected.includes('.')) {
        e.preventDefault();
      } else if (e.key === ',') {
        e.preventDefault();
        replaceText(
          input,
          parseTypedAmount(e.key),
          selectionStart,
          selectionEnd,
        );
      }
      return;
    }

    // 🚫 Prevent typing a number > maxValue
    if (maxValue !== undefined && maxValue && /[0-9]/.test(e.key)) {
      // build next value
      const nextValue =
        value.slice(0, selectionStart) + e.key + value.slice(selectionEnd);

      // remove commas, then parse
      const numericValue = Number(nextValue.replace(/,/g, ''));

      if (numericValue > maxValue) {
        e.preventDefault();
      }
    }
  };

type NumberInputProps = InputNumberProps<number> & {
  /** Further decimals of a pasted amount are cut off */
  maxDecimals?: number;
  /** A pasted amount can be read in two ways; the field keeps its value */
  onAmbiguousPaste?: () => void;
};

const handlePaste =
  ({ maxDecimals, onAmbiguousPaste }: NumberInputProps) =>
  (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const amount = parsePastedAmount(e.clipboardData.getData('text'));
    if (amount === null) onAmbiguousPaste?.();
    if (!amount) return;

    const [whole, fraction = ''] = amount.split('.');
    const decimals = fraction.slice(0, maxDecimals);
    const input = e.currentTarget;
    replaceText(
      input,
      decimals ? `${whole}.${decimals}` : whole,
      0,
      input.value.length,
    );
  };

export const NumberInput = ({
  value,
  max,
  maxDecimals,
  onAmbiguousPaste,
  ...rest
}: NumberInputProps) => (
  <InputNumber<number>
    {...rest}
    value={typeof value === 'string' ? parseFloat(value) : value}
    // example: 1234567.8924 => "1,234,567.8924"
    formatter={(value) => {
      const [intPart, decPart] = `${value}`.split('.');
      const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return decPart !== undefined
        ? `${formattedInt}.${decPart}`
        : formattedInt;
    }}
    onKeyDown={allowOnlyNumbers(max)}
    onPaste={handlePaste({ maxDecimals, onAmbiguousPaste })}
    onDrop={(e: DragEvent<HTMLInputElement>) => e.preventDefault()}
  />
);
