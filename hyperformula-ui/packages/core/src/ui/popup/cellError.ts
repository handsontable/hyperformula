import { CN } from "../../theme/classNames";
import type { CellErrorDetails } from "./types";

const MAX_DESCRIPTION_LENGTH = 120;
const ERROR_CODE_SEPARATOR = " — ";
const BARE_ERROR_CODE = /^#\S+$/;

/**
 * Reads an engine error value into its code (`title`, for example `#NAME?`), its full message
 * (`description`), and the short text for screen readers (`accessibleDescription`), or `null`
 * when `value` is not an error. Both texts are left out when the engine gives no message.
 *
 * @category Popups
 */
export function cellErrorDetails(value: unknown): CellErrorDetails | null {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return null;
  }

  const errorValue = value as { value?: string; type?: string; message?: string };
  const title = errorValue.value || `#${errorValue.type ?? "ERROR"}`;

  if (!errorValue.message) {
    return { title };
  }

  const description = errorValue.message;
  const accessibleDescription = toErrorDescription(`${title}${ERROR_CODE_SEPARATOR}${description}`);

  return accessibleDescription === null
    ? { title, description }
    : { title, description, accessibleDescription };
}

/**
 * Extracts a display message from an engine error value (`#CODE — message`), or `null` when
 * `value` is not an error.
 *
 * @category Popups
 */
export function cellErrorMessage(value: unknown): string | null {
  const details = cellErrorDetails(value);

  if (!details) {
    return null;
  }

  return details.description === undefined
    ? details.title
    : `${details.title}${ERROR_CODE_SEPARATOR}${details.description}`;
}

/**
 * Marks (`message`) or clears (`null`) a cell element's error state — class, data attribute,
 * and `aria-invalid`. Adapter-facing: the host renders the error, core never does.
 *
 * @category Popups
 */
export function setCellError(element: HTMLElement, message: string | null): void {
  if (message) {
    element.classList.add(CN.cellError);
    element.dataset.hfeError = message;
    element.setAttribute("aria-invalid", "true");
  } else {
    element.classList.remove(CN.cellError);
    delete element.dataset.hfeError;
    element.removeAttribute("aria-invalid");
  }
}

export function toErrorDescription(message: string): string | null {
  const firstLine = message.split("\n", 1)[0]?.trim() ?? "";
  const separatorIndex = firstLine.indexOf(ERROR_CODE_SEPARATOR);

  if (separatorIndex === -1 && BARE_ERROR_CODE.test(firstLine)) {
    return null;
  }

  const body =
    separatorIndex === -1
      ? firstLine
      : firstLine.slice(separatorIndex + ERROR_CODE_SEPARATOR.length).trim();
  const sentenceEnd = /[.!?](?=\s|$)/.exec(body);
  const sentence = sentenceEnd ? body.slice(0, sentenceEnd.index + 1) : body;

  if (sentence.length === 0) {
    return null;
  }

  if (sentence.length <= MAX_DESCRIPTION_LENGTH) {
    return sentence;
  }

  const cut = sentence.slice(0, MAX_DESCRIPTION_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");

  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
