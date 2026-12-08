import { ChangeEvent, ClipboardEvent, useCallback, useState } from 'react';

type TextField = HTMLInputElement | HTMLTextAreaElement;

// What the field inserts: a textarea turns CRLF into LF, a single-line input drops line breaks.
const normaliseLineBreaks = (text: string, isMultiline: boolean) =>
  isMultiline ? text.replace(/\r\n?/g, '\n') : text.replace(/[\r\n]/g, '');

/** Flags a paste cut at `maxLength` until the field is edited back under it. */
export const useCutOnPaste = (maxLength: number) => {
  const [isCut, setIsCut] = useState(false);

  const onPaste = useCallback(
    (event: ClipboardEvent<TextField>) => {
      const field = event.currentTarget;
      const { value, selectionStart, selectionEnd } = field;
      const replaced = (selectionEnd ?? 0) - (selectionStart ?? 0);
      const pasted = normaliseLineBreaks(
        event.clipboardData.getData('text'),
        field instanceof HTMLTextAreaElement,
      );
      // A paste with no text, such as an image, leaves the field as it was.
      if (!pasted) return;
      setIsCut(value.length - replaced + pasted.length > maxLength);
    },
    [maxLength],
  );

  const onChange = useCallback(
    (event: ChangeEvent<TextField>) => {
      if (event.target.value.length < maxLength) setIsCut(false);
    },
    [maxLength],
  );

  const reset = useCallback(() => setIsCut(false), []);

  return { isCut, onPaste, onChange, reset };
};
