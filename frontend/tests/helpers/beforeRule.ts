/**
 * The body of the `::before` rule styled-components wrote for the element, if
 * any; jsdom's getComputedStyle can't read pseudo-elements.
 */
export const beforeRule = (element: Element) => {
  const css = Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent)
    .join('');
  return Array.from(element.classList)
    .map((name) => css.match(new RegExp(`\\.${name}::before\\{([^}]*)\\}`)))
    .find(Boolean)?.[1];
};
