import { ChangeEvent, ClipboardEvent, useCallback, useState } from 'react';

type TextField = HTMLInputElement | HTMLTextAreaElement;

// What the field inserts: a textarea turns CRLF into LF, a single-line input turns each line break into a space.
const normaliseLineBreaks = (text: string, isMultiline: boolean) =>
  text.replace(/\r\n|\r|\n/g, isMultiline ? '\n' : ' ');

/** Flags a paste cut at `maxLength` until the field is edited more than one unit under it. */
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
      // An empty paste (an image, a file) leaves the note as it was.
      if (pasted) setIsCut(value.length - replaced + pasted.length > maxLength);
    },
    [maxLength],
  );

  const onChange = useCallback(
    (event: ChangeEvent<TextField>) => {
      // The cut never splits an emoji, so a cut field can hold one unit under the limit.
      if (event.target.value.length < maxLength - 1) setIsCut(false);
    },
    [maxLength],
  );

  const reset = useCallback(() => setIsCut(false), []);

  return { isCut, onPaste, onChange, reset };
};
