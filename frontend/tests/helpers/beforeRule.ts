// jsdom's getComputedStyle can't read ::before, so read the rule styled-components wrote.
export const beforeRule = (element: Element) => {
  const css = Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent)
    .join('');
  return Array.from(element.classList)
    .map((name) => css.match(new RegExp(`\\.${name}::before\\{([^}]*)\\}`)))
    .find(Boolean)?.[1];
};
