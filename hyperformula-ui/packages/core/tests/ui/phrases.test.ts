import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../src/ui/phrases";

describe("DEFAULT_PHRASES.cellError", () => {
  it("ends a message without closing punctuation with a full stop", () => {
    expect(DEFAULT_PHRASES.cellError("A1", "#N/A — value not found")).toBe(
      "Error in A1: #N/A — value not found.",
    );
  });

  it("ends with the message's own full stop when the message ends with one", () => {
    expect(DEFAULT_PHRASES.cellError("A1", "#REF! — Invalid reference.")).toBe(
      "Error in A1: #REF! — Invalid reference.",
    );
  });

  it("ends with the exclamation mark of a bare error code", () => {
    expect(DEFAULT_PHRASES.cellError("A1", "#REF!")).toBe("Error in A1: #REF!");
  });

  it("ends with the question mark of a bare error code", () => {
    expect(DEFAULT_PHRASES.cellError("A1", "#NAME?")).toBe("Error in A1: #NAME?");
  });
});

describe("DEFAULT_PHRASES.errorTypeDescription", () => {
  it.each([
    ["DIV_BY_ZERO", "Division by zero."],
    ["NA", "The value is not available."],
    ["NAME", "Invalid name."],
    ["NUM", "Invalid number."],
    ["REF", "Invalid reference."],
    ["VALUE", "Wrong type of argument."],
    ["ERROR", "An error occurred."],
    ["CALC", "Calculation error."],
    ["LIC", "License key problem."],
  ])("describes the %s error type", (errorType, description) => {
    expect(DEFAULT_PHRASES.errorTypeDescription(errorType)).toBe(description);
  });

  it("has no description for the CYCLE error type", () => {
    expect(DEFAULT_PHRASES.errorTypeDescription("CYCLE")).toBe(null);
  });

  it("has no description for an unknown error type", () => {
    expect(DEFAULT_PHRASES.errorTypeDescription("UNKNOWN")).toBe(null);
  });

  it("has no description for a name inherited from Object", () => {
    expect(DEFAULT_PHRASES.errorTypeDescription("constructor")).toBe(null);
  });

  it("has no description for a method name inherited from Object", () => {
    expect(DEFAULT_PHRASES.errorTypeDescription("toString")).toBe(null);
  });
});
