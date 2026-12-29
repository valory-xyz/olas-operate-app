import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

/** @param listId The list shown in the area; another one starts from the top. */
export const useListFade = (listId: string) => {
  const [fade, setFade] = useState({ top: false, bottom: false });
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const updateFade = useCallback(() => {
    const node = scrollAreaRef.current;
    if (!node) return;

    const { scrollTop, scrollHeight, clientHeight } = node;
    setFade({
      top: scrollTop > 0,
      bottom: scrollTop + clientHeight < scrollHeight - 1,
    });
  }, []);

  useEffect(() => {
    const node = scrollAreaRef.current;
    if (!node) return;

    const observer = new ResizeObserver(updateFade);
    observer.observe(node);
    node.addEventListener('scroll', updateFade);

    return () => {
      observer.disconnect();
      node.removeEventListener('scroll', updateFade);
    };
  }, [updateFade]);

  useLayoutEffect(() => {
    if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = 0;
    updateFade();
  }, [listId, updateFade]);

  return { fade, ref: scrollAreaRef };
};
