import { describe, expect, it } from "vitest";
import { Lexer } from "../../src/lexer/lexer";
import { TokenType } from "../../src/lexer/tokens";

const nonWs = (lexer: Lexer, source: string) =>
  lexer.tokenize(source).filter((token) => token.type !== TokenType.WHITESPACE);

const types = (lexer: Lexer, source: string) => nonWs(lexer, source).map((token) => token.type);

describe("Lexer reference limits", () => {
  const lex = new Lexer();

  it("lexes '=CONCATENATEA1' as an identifier, not a cell reference", () => {
    expect(nonWs(lex, "=CONCATENATEA1").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "CONCATENATEA1" },
    ]);
  });

  it("lexes '=A9999999999999999' as an identifier, not a cell reference", () => {
    expect(types(lex, "=A9999999999999999")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("keeps '=A1', '=ZZZ1' and '=A40000' as cell references with the default limits", () => {
    expect(types(lex, "=A1")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
    expect(types(lex, "=ZZZ1")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
    expect(types(lex, "=A40000")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
  });

  it("lexes '=AAAA1' and '=A40001' as identifiers with the default limits", () => {
    expect(types(lex, "=AAAA1")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=A40001")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("moves the limit with custom maxColumns and maxRows", () => {
    const small = new Lexer({ maxColumns: 2, maxRows: 10 });

    expect(types(small, "=B10")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
    expect(types(small, "=C1")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(small, "=A11")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);

    const large = new Lexer({ maxColumns: 16_384, maxRows: 1_048_576 });

    expect(types(large, "=A1048576")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
    expect(types(large, "=A1048577")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("does not lex '=AA1:ZZZZZZZ1' as a range reference", () => {
    expect(types(lex, "=AA1:ZZZZZZZ1")).toEqual([
      TokenType.OPERATOR,
      TokenType.CELL_REF,
      TokenType.OPERATOR,
      TokenType.IDENT,
    ]);
  });

  it("does not lex a range whose start is past the limit as a range reference", () => {
    const tokens = types(lex, "=A40001:A2");

    expect(tokens).not.toContain(TokenType.RANGE_REF);
    expect(tokens.slice(0, 2)).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("does not lex a sheet-qualified reference past the limit as a cell or range reference", () => {
    expect(types(lex, "=Sheet1!A40001")).not.toContain(TokenType.CELL_REF);
    expect(types(lex, "=Sheet1!A1:ZZZZ1")).not.toContain(TokenType.RANGE_REF);
  });

  it("does not lex a whole-column range past maxColumns as a range reference", () => {
    expect(types(lex, "=A:ZZZ")).toEqual([TokenType.OPERATOR, TokenType.RANGE_REF]);
    expect(types(lex, "=A:AAAA")).not.toContain(TokenType.RANGE_REF);
  });

  it("does not lex a whole-row range past maxRows as a range reference", () => {
    expect(types(lex, "=1:40000")).toEqual([TokenType.OPERATOR, TokenType.RANGE_REF]);
    expect(types(lex, "=1:40001")).not.toContain(TokenType.RANGE_REF);
  });

  it("lexes an absolute reference past the limit as one identifier, like a relative one", () => {
    expect(nonWs(lex, "=$A$40001").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "$A$40001" },
    ]);
    expect(types(lex, "=$AAAA1")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=A1:$A$40001")).toEqual([
      TokenType.OPERATOR,
      TokenType.CELL_REF,
      TokenType.OPERATOR,
      TokenType.IDENT,
    ]);
  });

  it("does not lex row 0 as a reference", () => {
    expect(nonWs(lex, "=A0").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "A0" },
    ]);
    expect(types(lex, "=$A$0")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=A0:A2")).not.toContain(TokenType.RANGE_REF);
    expect(types(lex, "=A0:A2").slice(0, 2)).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=0:1")).not.toContain(TokenType.RANGE_REF);
  });

  it("lexes a sheet-qualified cell reference past the limit as one identifier, not an error", () => {
    expect(nonWs(lex, "=Sheet1!A40001").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001" },
    ]);
    expect(nonWs(lex, "=Sheet1!$A$40001").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!$A$40001" },
    ]);
    expect(nonWs(lex, "='My Sheet'!A40001").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "'My Sheet'!A40001" },
    ]);
    expect(types(lex, "=Sheet1!AAAA1")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=Sheet1!A0")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("lexes a sheet-qualified whole-column or whole-row range past the limit as one identifier, not an error", () => {
    expect(nonWs(lex, "=Sheet1!A:AAAA").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A:AAAA" },
    ]);
    expect(types(lex, "=Sheet1!1:40001")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "=Sheet1!0:1")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
    expect(types(lex, "='My Sheet'!$A:$AAAA")).toEqual([TokenType.OPERATOR, TokenType.IDENT]);
  });

  it("lexes a sheet-qualified range whose start is past the limit as one identifier through its end", () => {
    expect(nonWs(lex, "=Sheet1!A40001:A1").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:A1" },
    ]);
    expect(nonWs(lex, "=Sheet1!AAAA1:B2").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!AAAA1:B2" },
    ]);
    expect(nonWs(lex, "='My Sheet'!A0:$B$2").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "'My Sheet'!A0:$B$2" },
    ]);
    expect(nonWs(lex, "=Sheet1!A40001:A1+B1").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:A1" },
      { type: TokenType.OPERATOR, value: "+" },
      { type: TokenType.CELL_REF, value: "B1" },
    ]);
    expect(nonWs(lex, "=Sheet1!A1:B2").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.RANGE_REF, value: "Sheet1!A1:B2" },
    ]);
  });

  it("lexes a sheet-qualified range end and every later ':' part into the identifier when the start is past the limit", () => {
    expect(
      nonWs(lex, "=Sheet1!A40001:Sheet1!A1").map(({ type, value }) => ({ type, value })),
    ).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:Sheet1!A1" },
    ]);
    expect(
      nonWs(lex, "=Sheet1!A40001:'My Sheet'!$A$1").map(({ type, value }) => ({ type, value })),
    ).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:'My Sheet'!$A$1" },
    ]);
    expect(nonWs(lex, "=Sheet1!A40001:A:B").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:A:B" },
    ]);
    expect(
      nonWs(lex, "=Sheet1!A40001:A1:B2+C1").map(({ type, value }) => ({ type, value })),
    ).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.IDENT, value: "Sheet1!A40001:A1:B2" },
      { type: TokenType.OPERATOR, value: "+" },
      { type: TokenType.CELL_REF, value: "C1" },
    ]);
    expect(nonWs(lex, "=Sheet1!A1:Sheet1!B2").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.CELL_REF, value: "Sheet1!A1" },
      { type: TokenType.OPERATOR, value: ":" },
      { type: TokenType.CELL_REF, value: "Sheet1!B2" },
    ]);
  });

  it("keeps in-limit sheet-qualified references as references and invalid text after a sheet prefix as an error", () => {
    expect(types(lex, "=Sheet1!A1")).toEqual([TokenType.OPERATOR, TokenType.CELL_REF]);
    expect(types(lex, "=Sheet1!A:ZZZ")).toEqual([TokenType.OPERATOR, TokenType.RANGE_REF]);
    expect(types(lex, "=Sheet1!1:40000")).toEqual([TokenType.OPERATOR, TokenType.RANGE_REF]);
    expect(nonWs(lex, "=Sheet1!+1").map(({ type, value }) => ({ type, value }))).toEqual([
      { type: TokenType.OPERATOR, value: "=" },
      { type: TokenType.ERROR, value: "Sheet1!" },
      { type: TokenType.OPERATOR, value: "+" },
      { type: TokenType.NUMBER, value: "1" },
    ]);
  });
});
