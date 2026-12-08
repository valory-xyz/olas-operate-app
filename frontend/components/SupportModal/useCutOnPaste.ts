import { ChangeEvent, ClipboardEvent, useCallback, useState } from 'react';

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Whether the last paste into a field with this `maxLength` was cut at the limit. */
export const useCutOnPaste = (maxLength: number) => {
  const [isCut, setIsCut] = useState(false);

  const onPaste = useCallback(
    (event: ClipboardEvent<TextField>) => {
      const { value, selectionStart, selectionEnd } = event.currentTarget;
      const replaced = (selectionEnd ?? 0) - (selectionStart ?? 0);
      const pasted = event.clipboardData.getData('text');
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
