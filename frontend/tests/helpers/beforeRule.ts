import { styledRulesOf } from './styledRules';

// jsdom's getComputedStyle can't read ::before, so read the rule styled-components wrote.
export const beforeRule = (element: Element) =>
  styledRulesOf(element).match(/^\.[\w-]+::before\{([^}]*)\}/m)?.[1];
