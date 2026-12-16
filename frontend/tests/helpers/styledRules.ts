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

// styled-components and the design space commas differently, so compare without those spaces.
const withoutCommaSpaces = (value: string) => value.replace(/,\s+/g, ',');

// Every box-shadow value styled-components wrote for an element.
export const boxShadowsOf = (element: Element) =>
  Array.from(styledRulesOf(element).matchAll(/box-shadow:([^;}]*)/g), (match) =>
    withoutCommaSpaces(match[1]),
  );

// The Elevation/Card Large value exactly as the design gives it, so a slip in SHADOW fails the suites.
export const CARD_LARGE_SHADOW = withoutCommaSpaces(
  '0 74px 21px 0 rgba(170,193,203,0), 0 47px 19px 0 rgba(170,193,203,0.01), 0 26px 16px 0 rgba(170,193,203,0.05), 0 12px 12px 0 rgba(170,193,203,0.09), 0 3px 6px 0 rgba(170,193,203,0.1)',
);
