import type { Phrases } from "./types";

// No CYCLE entry: the engine gives the #CYCLE! of a circular reference its own message, so only a
// typed #CYCLE! reaches this table, and that is not a circular reference. With an engine older
// than that message, a circular reference shows the bare code too.
const ERROR_TYPE_DESCRIPTIONS: ReadonlyMap<string, string> = new Map([
  ["DIV_BY_ZERO", "Division by zero."],
  ["NA", "The value is not available."],
  ["NAME", "Invalid name."],
  ["NUM", "Invalid number."],
  ["REF", "Invalid reference."],
  ["VALUE", "Wrong type of argument."],
  ["ERROR", "An error occurred."],
  ["CALC", "Calculation error."],
  ["LIC", "License key problem."],
]);
const CLOSING_PUNCTUATION = /[.!?]$/;

/**
 * The English phrases the editor uses unless the `phrases` option replaces them.
 *
 * @category Utilities
 */
export const DEFAULT_PHRASES: Readonly<Phrases> = Object.freeze({
  formulaEditor: "Formula editor",
  formulaInput: "Formula input",
  cellAddress: "Cell address",
  formulaSuggestions: "Formula suggestions",
  acceptSuggestionHint: "to accept.",
  navigateSuggestionsHint: "to navigate",
  functionHelp: "Function help",
  functionHelpFor: (functionName: string) => `${functionName} function help`,
  functionExample: "Example",
  functionDescription: "About",
  optionalArgument: "optional",
  repeatableArgument: "repeatable",
  learnMore: "Learn more",
  close: "Close",
  invalidCellAddress: (text: string) => `Invalid cell address: ${text}`,
  cellUnavailable: (text: string) => `Cannot select ${text}`,
  cellError: (cellAddress: string, message: string) =>
    `Error in ${cellAddress}: ${message}${CLOSING_PUNCTUATION.test(message) ? "" : "."}`,
  dependentCellErrors: (count: number) =>
    count === 1 ? "1 more cell now contains an error." : `${count} more cells now contain errors.`,
  errorTypeDescription: (errorType: string) => ERROR_TYPE_DESCRIPTIONS.get(errorType) ?? null,
});

export function resolvePhrases(overrides?: Partial<Phrases>): Phrases {
  return { ...DEFAULT_PHRASES, ...overrides };
}
