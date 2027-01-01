/** Users type a comma or a point for decimals; Pearl only ever shows a comma for grouping. */
export const parseTypedAmount = (text: string): string =>
  text.replace(/,/g, '.');

const isGrouped = (text: string, separator: ',' | '.') =>
  new RegExp(`^\\d{1,3}(\\${separator}\\d{3})+$`).test(text);

const withLeadingZero = (amount: string) =>
  amount.startsWith('.') ? `0${amount}` : amount;

/**
 * A pasted amount with a point for decimals, `null` when it can be read in two
 * ways, and an empty string when it isn't an amount.
 */
export const parsePastedAmount = (text: string): string | null => {
  const amount = text.replace(/\s/g, '');
  if (!/\d/.test(amount) || !/^[\d.,]+$/.test(amount)) return '';

  const separators = amount.replace(/\d/g, '');
  if (separators.length === 0) return amount;

  if (separators.length === 1) {
    if (separators === '.') return withLeadingZero(amount);
    const couldBeGrouping = isGrouped(amount, ',') && !amount.startsWith('0');
    return couldBeGrouping ? null : withLeadingZero(parseTypedAmount(amount));
  }

  const decimal = separators.slice(-1);
  const grouping = separators[0] as ',' | '.';
  if (decimal === grouping) {
    return isGrouped(amount, grouping) ? amount.replaceAll(grouping, '') : '';
  }

  const [whole, fraction, ...rest] = amount.split(decimal);
  if (rest.length > 0 || !isGrouped(whole, grouping)) return '';
  return `${whole.replaceAll(grouping, '')}.${fraction}`;
};
