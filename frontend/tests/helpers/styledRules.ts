// jsdom ignores specificity, so tests read the rules styled-components wrote for an element.
export const styledRulesOf = (element: Element) => {
  const css = Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent ?? '')
    .join('');
  return Array.from(element.classList)
    .filter((className) => !/^(ant|css)-/.test(className))
    .flatMap(
      (className) =>
        css.match(new RegExp(`\\.${className}[^{]*\\{[^}]*\\}`, 'g')) ?? [],
    )
    .join('\n');
};
