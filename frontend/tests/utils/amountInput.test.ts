import { parsePastedAmount, parseTypedAmount } from '../../utils/amountInput';

describe('parseTypedAmount', () => {
  it.each([
    ['0,05', '0.05'],
    ['1,5', '1.5'],
    ['1.5', '1.5'],
  ])('reads %s as %s', (typed, expected) => {
    expect(parseTypedAmount(typed)).toBe(expected);
  });
});

describe('parsePastedAmount', () => {
  it.each([
    ['0,05', '0.05'],
    ['1,5', '1.5'],
    ['5,', '5.'],
    [',5', '0.5'],
    ['.5', '0.5'],
    ['42', '42'],
    ['1,234.56', '1234.56'],
    ['1.234,56', '1234.56'],
    ['1,234,567.8', '1234567.8'],
    ['1.234', '1.234'],
    ['0,123', '0.123'],
    ['1234,567', '1234.567'],
    ['1,234,567', '1234567'],
    ['1.234.567', '1234567'],
    [' 1 234,56\n', '1234.56'],
  ])('reads %s as %s', (pasted, expected) => {
    expect(parsePastedAmount(pasted)).toBe(expected);
  });

  it.each(['1,234', '12,345', '999,000'])(
    'returns null for %s, which can be read in two ways',
    (pasted) => {
      expect(parsePastedAmount(pasted)).toBeNull();
    },
  );

  it.each(['', 'abc', '-5', '1e18', '0x12', '.', '1,23,4', '1.2.3', '12,34.5'])(
    'finds no amount in "%s"',
    (pasted) => {
      expect(parsePastedAmount(pasted)).toBe('');
    },
  );
});
