import {
  cardStyles,
  narrowCardStyles,
} from '../../../components/ui/styles/cardStyles';

describe('cardStyles', () => {
  it('keeps the default column 552px wide and centred', () => {
    expect(cardStyles).toEqual({ width: 552, margin: '0 auto' });
  });

  it('narrows the column to 516px, still centred (row 203a)', () => {
    expect(narrowCardStyles).toEqual({ width: 516, margin: '0 auto' });
  });
});
