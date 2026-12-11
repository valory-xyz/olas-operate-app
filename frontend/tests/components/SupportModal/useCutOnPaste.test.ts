import { act, renderHook } from '@testing-library/react';
import type { ChangeEvent, ClipboardEvent } from 'react';

import { useCutOnPaste } from '../../../components/SupportModal/useCutOnPaste';

const MAX = 10;

const pasteInto = (
  value: string,
  pasted: string,
  selection: [number, number] = [value.length, value.length],
) =>
  ({
    currentTarget: {
      value,
      selectionStart: selection[0],
      selectionEnd: selection[1],
    },
    clipboardData: { getData: () => pasted },
  }) as unknown as ClipboardEvent<HTMLInputElement>;

const changeTo = (value: string) =>
  ({ target: { value } }) as unknown as ChangeEvent<HTMLInputElement>;

describe('useCutOnPaste', () => {
  it('flags a paste that goes over the limit', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));

    act(() => result.current.onPaste(pasteInto('abc', 'x'.repeat(8))));

    expect(result.current.isCut).toBe(true);
  });

  it('does not flag a paste that fits exactly', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));

    act(() => result.current.onPaste(pasteInto('abc', 'x'.repeat(7))));

    expect(result.current.isCut).toBe(false);
  });

  it('counts the selected text as replaced by the paste', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));

    act(() =>
      result.current.onPaste(pasteInto('x'.repeat(MAX), 'yyy', [0, 3])),
    );

    expect(result.current.isCut).toBe(false);
  });

  it('keeps the flag while the field stays at the limit and clears it below', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    act(() => result.current.onPaste(pasteInto('', 'x'.repeat(MAX + 5))));

    act(() => result.current.onChange(changeTo('x'.repeat(MAX))));
    expect(result.current.isCut).toBe(true);

    act(() => result.current.onChange(changeTo('x'.repeat(MAX - 1))));
    expect(result.current.isCut).toBe(false);
  });

  it('keeps the flag when the cut stops before an emoji it would split', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    const pasted = `a${'😀'.repeat(MAX)}`;

    act(() => result.current.onPaste(pasteInto('', pasted)));
    act(() => result.current.onChange(changeTo(pasted.slice(0, MAX - 1))));
    expect(result.current.isCut).toBe(true);

    act(() => result.current.onChange(changeTo(pasted.slice(0, MAX - 2))));
    expect(result.current.isCut).toBe(false);
  });

  it('reads the surrogate pair at the cut in the pasted text, not the field', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    const pasted = `a${'😀'.repeat(MAX)}`;
    // 'abc' leaves room for 7 units: 'a' and three whole emoji, so the cut leaves 10.
    const cut = `abc${pasted.slice(0, 7)}`;

    act(() => result.current.onPaste(pasteInto('abc', pasted)));
    act(() => result.current.onChange(changeTo(cut)));
    expect(result.current.isCut).toBe(true);

    act(() => result.current.onChange(changeTo(`abc${'😀'.repeat(3)}`)));
    expect(result.current.isCut).toBe(false);
  });

  it('counts each line break in a single-line paste as a space', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));

    act(() => result.current.onPaste(pasteInto('', 'xxxx\r\nxxxx\nx')));

    expect(result.current.isCut).toBe(true);
  });

  it('keeps the flag through a paste with no text', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    act(() => result.current.onPaste(pasteInto('', 'x'.repeat(MAX + 1))));

    act(() => result.current.onPaste(pasteInto('x'.repeat(MAX), '')));

    expect(result.current.isCut).toBe(true);
  });

  it('clears the flag when a paste replaces the whole field and fits exactly', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    act(() => result.current.onPaste(pasteInto('', 'x'.repeat(MAX + 1))));

    act(() =>
      result.current.onPaste(
        pasteInto('x'.repeat(MAX), 'y'.repeat(MAX), [0, MAX]),
      ),
    );

    expect(result.current.isCut).toBe(false);
  });

  it('clears the flag on reset', () => {
    const { result } = renderHook(() => useCutOnPaste(MAX));
    act(() => result.current.onPaste(pasteInto('', 'x'.repeat(MAX + 1))));

    act(() => result.current.reset());

    expect(result.current.isCut).toBe(false);
  });
});
