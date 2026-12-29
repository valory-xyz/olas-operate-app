/** jsdom has no ResizeObserver; this one never reports a change. */
export const stubResizeObserver = () => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
};
