import { ChangeEvent, ClipboardEvent, useCallback, useState } from 'react';

type TextField = HTMLInputElement | HTMLTextAreaElement;

// What the field inserts: a textarea turns CRLF into LF, a single-line input turns each line break into a space.
const normaliseLineBreaks = (text: string, isMultiline: boolean) =>
  text.replace(/\r\n|\r|\n/g, isMultiline ? '\n' : ' ');

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

// The field keeps what fits, but never half of a surrogate pair.
const fittingLength = (pasted: string, room: number) =>
  room > 0 && isHighSurrogate(pasted.charCodeAt(room - 1)) ? room - 1 : room;

/** Flags a paste cut at `maxLength` until the field is edited below the length the cut left. */
export const useCutOnPaste = (maxLength: number) => {
  const [cutLength, setCutLength] = useState<number | null>(null);

  const onPaste = useCallback(
    (event: ClipboardEvent<TextField>) => {
      const field = event.currentTarget;
      const { value, selectionStart, selectionEnd } = field;
      const remaining =
        value.length - ((selectionEnd ?? 0) - (selectionStart ?? 0));
      const pasted = normaliseLineBreaks(
        event.clipboardData.getData('text'),
        field instanceof HTMLTextAreaElement,
      );
      // An empty paste (an image, a file) leaves the note as it was.
      if (!pasted) return;
      const room = maxLength - remaining;
      setCutLength(
        pasted.length > room ? remaining + fittingLength(pasted, room) : null,
      );
    },
    [maxLength],
  );

  const onChange = useCallback((event: ChangeEvent<TextField>) => {
    const { length } = event.target.value;
    setCutLength((cut) => (cut !== null && length < cut ? null : cut));
  }, []);

  const reset = useCallback(() => setCutLength(null), []);

  return { isCut: cutLength !== null, onPaste, onChange, reset };
};
