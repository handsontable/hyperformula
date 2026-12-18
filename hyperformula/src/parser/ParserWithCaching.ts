/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {IToken, tokenMatcher, ILexingResult} from 'chevrotain'
import {CellError, ErrorType, SimpleCellAddress} from '../Cell'
import {ErrorMessage} from '../error-message'
import {FunctionRegistry} from '../interpreter/FunctionRegistry'
import {AstNodeType, buildParsingErrorAst, CellAddress, collectDependencies, RelativeDependency} from './'
import {
  cellAddressFromString,
  columnAddressFromString,
  rowAddressFromString,
  ResolveSheetReferenceFn,
} from './addressRepresentationConverters'
import {Ast, imageWithWhitespace, ParsingError, ParsingErrorType, RangeSheetReferenceType} from './Ast'
import {binaryOpTokenMap} from './binaryOpTokenMap'
import {Cache} from './Cache'
import {FormulaLexer, FormulaParser, ExtendedToken} from './FormulaParser'
import {
  buildLexerConfig,
  canonicalOffsetProcedureNameFromToken,
  canonicalProcedureNameFromToken,
  CellReference,
  ColumnRange,
  LexerConfig,
  ProcedureName,
  RowRange,
} from './LexerConfig'
import {ParserConfig} from './ParserConfig'
import {formatNumber} from './Unparser'
import {ColumnAddress} from './ColumnAddress'
import {RowAddress} from './RowAddress'

/**
 * What the parser found about the functions a formula calls.
 */
export interface FunctionCallFlags {
  hasVolatileFunction: boolean,
  hasStructuralChangeFunction: boolean,
  /**
   * True if the formula calls a function that finds the cells it reads while it runs, such as INDIRECT, so the formula
   * may have runtime dependencies.
   */
  mayReadCellsAtRuntime: boolean,
}

export interface ParsingResult extends FunctionCallFlags {
  ast: Ast,
  errors: ParsingError[],
  dependencies: RelativeDependency[],
}

/**
 * Parses formula using caching if feasible.
 */
export class ParserWithCaching {
  public statsCacheUsed: number = 0
  private cache: Cache
  private lexer: FormulaLexer
  private readonly lexerConfig: LexerConfig
  private formulaParser: FormulaParser
  private formulaAddress?: SimpleCellAddress

  constructor(
    private readonly config: ParserConfig,
    private readonly functionRegistry: FunctionRegistry,
    private readonly resolveSheetReference: ResolveSheetReferenceFn,
  ) {
    this.lexerConfig = buildLexerConfig(config)
    this.lexer = new FormulaLexer(this.lexerConfig)
    this.formulaParser = new FormulaParser(this.lexerConfig, this.resolveSheetReference)
    this.cache = new Cache(this.functionRegistry, config.maxParserCacheSize)
  }

  /**
   * Parses a formula.
   *
   * @param text - formula to parse
   * @param formulaAddress - address with regard to which formula should be parsed. Impacts computed addresses in R0C0 format.
   */
  public parse(text: string, formulaAddress: SimpleCellAddress): ParsingResult {
    this.formulaAddress = formulaAddress
    const lexerResult = this.tokenizeFormula(text)

    if (lexerResult.errors.length > 0) {
      const errors = lexerResult.errors.map((e) =>
        ({
          type: ParsingErrorType.LexingError,
          message: e.message,
        }),
      )
      return {
        ast: buildParsingErrorAst(),
        errors,
        hasVolatileFunction: false,
        hasStructuralChangeFunction: false,
        mayReadCellsAtRuntime: false,
        dependencies: []
      }
    }

    const hash = this.computeHashFromTokens(lexerResult.tokens, formulaAddress)

    let cacheResult = this.cache.get(hash)
    if (cacheResult !== undefined) {
      ++this.statsCacheUsed
    } else {
      const processedTokens = this.bindWhitespacesToTokens(lexerResult.tokens)
      const parsingResult = this.formulaParser.parseFromTokens(processedTokens, formulaAddress)

      if (parsingResult.errors.length > 0) {
        return {...parsingResult, hasVolatileFunction: false, hasStructuralChangeFunction: false, mayReadCellsAtRuntime: false, dependencies: []}
      } else {
        cacheResult = this.cache.set(hash, parsingResult.ast)
      }
    }

    const {ast, hasVolatileFunction, hasStructuralChangeFunction, mayReadCellsAtRuntime } = cacheResult
    const astWithNoReversedRanges = this.convertReversedRangesToRegularRanges(ast)
    const dependencies = collectDependencies(astWithNoReversedRanges, this.functionRegistry)

    return {ast: astWithNoReversedRanges, errors: [], hasVolatileFunction, hasStructuralChangeFunction, mayReadCellsAtRuntime, dependencies }
  }

  private convertReversedRangesToRegularRanges(ast: Ast): Ast {
    switch (ast.type) {
      case AstNodeType.EMPTY:
      case AstNodeType.NUMBER:
      case AstNodeType.STRING:
      case AstNodeType.ERROR:
      case AstNodeType.ERROR_WITH_RAW_INPUT:
      case AstNodeType.CELL_REFERENCE:
      case AstNodeType.NAMED_EXPRESSION:
        return ast
      case AstNodeType.CELL_RANGE: {
        const { start, end } = ast
        const orderedEnds = this.orderCellRangeEnds(start, end)
        return { ...ast, start: orderedEnds.start, end: orderedEnds.end }
      }
      case AstNodeType.COLUMN_RANGE: {
        const { start, end } = ast
        const orderedEnds = this.orderColumnRangeEnds(start, end)
        return { ...ast, start: orderedEnds.start, end: orderedEnds.end }
      }
      case AstNodeType.ROW_RANGE: {
        const { start, end } = ast
        const orderedEnds = this.orderRowRangeEnds(start, end)
        return { ...ast, start: orderedEnds.start, end: orderedEnds.end }
      }
      case AstNodeType.PERCENT_OP:
      case AstNodeType.PLUS_UNARY_OP:
      case AstNodeType.MINUS_UNARY_OP: {
        const valueFixed = this.convertReversedRangesToRegularRanges(ast.value)
        return { ...ast, value: valueFixed }
      }
      case AstNodeType.CONCATENATE_OP:
      case AstNodeType.EQUALS_OP:
      case AstNodeType.NOT_EQUAL_OP:
      case AstNodeType.LESS_THAN_OP:
      case AstNodeType.GREATER_THAN_OP:
      case AstNodeType.LESS_THAN_OR_EQUAL_OP:
      case AstNodeType.GREATER_THAN_OR_EQUAL_OP:
      case AstNodeType.MINUS_OP:
      case AstNodeType.PLUS_OP:
      case AstNodeType.TIMES_OP:
      case AstNodeType.DIV_OP:
      case AstNodeType.POWER_OP: {
        const leftFixed = this.convertReversedRangesToRegularRanges(ast.left)
        const rightFixed = this.convertReversedRangesToRegularRanges(ast.right)
        return { ...ast, left: leftFixed, right: rightFixed }
      }
      case AstNodeType.PARENTHESIS: {
        const exprFixed = this.convertReversedRangesToRegularRanges(ast.expression)
        return { ...ast, expression: exprFixed }
      }
      case AstNodeType.FUNCTION_CALL: {
        const argsFixed = ast.args.map(arg => this.convertReversedRangesToRegularRanges(arg))
        return { ...ast, args: argsFixed }
      }
      case AstNodeType.ARRAY: {
        const argsFixed = ast.args.map(argsRow => argsRow.map(arg => this.convertReversedRangesToRegularRanges(arg)))
        return { ...ast, args: argsFixed }
      }
    }
  }

  private orderCellRangeEnds(endA: CellAddress, endB: CellAddress): { start: CellAddress, end: CellAddress } {
    const ends = [ endA, endB ]
    const [ startCol, endCol ] = ends.map(e => e.toColumnAddress()).sort(ColumnAddress.compareByAbsoluteAddress(this.formulaAddress!))
    const [ startRow, endRow ] = ends.map(e => e.toRowAddress()).sort(RowAddress.compareByAbsoluteAddress(this.formulaAddress!))
    const [ startSheet, endSheet ] = ends.map(e => e.sheet).sort(ParserWithCaching.compareSheetIds.bind(this))

    return {
      start: CellAddress.fromColAndRow(startCol, startRow, startSheet),
      end: CellAddress.fromColAndRow(endCol, endRow, endSheet),
    }
  }

  private orderColumnRangeEnds(endA: ColumnAddress, endB: ColumnAddress): { start: ColumnAddress, end: ColumnAddress } {
    const ends = [ endA, endB ]
    const [ startCol, endCol ] = ends.sort(ColumnAddress.compareByAbsoluteAddress(this.formulaAddress!))
    const [ startSheet, endSheet ] = ends.map(e => e.sheet).sort(ParserWithCaching.compareSheetIds.bind(this))

    return {
      start: new ColumnAddress(startCol.type, startCol.col, startSheet),
      end: new ColumnAddress(endCol.type, endCol.col, endSheet),
    }
  }

  private orderRowRangeEnds(endA: RowAddress, endB: RowAddress): { start: RowAddress, end: RowAddress } {
    const ends = [ endA, endB ]
    const [ startRow, endRow ] = ends.sort(RowAddress.compareByAbsoluteAddress(this.formulaAddress!))
    const [ startSheet, endSheet ] = ends.map(e => e.sheet).sort(ParserWithCaching.compareSheetIds.bind(this))

    return {
      start: new RowAddress(startRow.type, startRow.row, startSheet),
      end: new RowAddress(endRow.type, endRow.row, endSheet),
    }
  }

  private static compareSheetIds(sheetA: number | undefined, sheetB: number | undefined): number {
    sheetA = sheetA != null ? sheetA : Infinity
    sheetB = sheetB != null ? sheetB : Infinity
    return sheetA - sheetB
  }

  /** Retrieves parsing metadata, rebuilding it from the retained AST after eviction. */
  public fetchCachedResultForAst(ast: Ast): ParsingResult {
    const hash = this.computeHashFromAst(ast)
    const cacheResult = this.cache.get(hash) ?? this.cache.set(hash, ast)
    const {ast: cachedAst, hasVolatileFunction, hasStructuralChangeFunction, mayReadCellsAtRuntime, relativeDependencies} = cacheResult
    return {ast: cachedAst, errors: [], hasVolatileFunction, hasStructuralChangeFunction, mayReadCellsAtRuntime, dependencies: relativeDependencies}
  }

  /**
   * Error nodes that print the same, such as `#REF!`, can stand for different errors: one typed into
   * the formula, another left where a removed row or column was referenced. The suffix keeps their
   * cache entries apart, so a cache hit never gives a formula the message of another formula's error.
   * It is empty for an error typed into the formula, whose hash then equals the hash computed from
   * the formula's tokens.
   */
  private static errorMessageHashSuffix(error?: CellError): string {
    if (error === undefined || error.message === ErrorMessage.ErrorLiteral) {
      return ''
    }
    return `\u0000${error.message ?? ''}`
  }

  public computeHashFromTokens(tokens: IToken[], baseAddress: SimpleCellAddress): string {
    let hash = ''
    let idx = 0
    while (idx < tokens.length) {
      const token = tokens[idx]
      if (tokenMatcher(token, CellReference)) {
        const cellAddress = cellAddressFromString(token.image, baseAddress, this.resolveSheetReference)
        if (cellAddress === undefined) {
          hash = hash.concat(token.image)
        } else {
          hash = hash.concat(cellAddress.hash(true))
        }
      } else if (tokenMatcher(token, ProcedureName)) {
        const canonicalProcedureName = canonicalProcedureNameFromToken(token.image, this.lexerConfig.functionMapping)
        hash = hash.concat(canonicalProcedureName, '(')
      } else if (tokenMatcher(token, this.lexerConfig.OffsetProcedureName)) {
        hash = hash.concat(canonicalOffsetProcedureNameFromToken(token.image))
      } else if (tokenMatcher(token, ColumnRange)) {
        const [start, end] = token.image.split(':')
        const startAddress = columnAddressFromString(start, baseAddress, this.resolveSheetReference)
        const endAddress = columnAddressFromString(end, baseAddress, this.resolveSheetReference)
        if (startAddress === undefined || endAddress === undefined) {
          hash = hash.concat('!REF')
        } else {
          hash = hash.concat(startAddress.hash(true), ':', endAddress.hash(true))
        }
      } else if (tokenMatcher(token, RowRange)) {
        const [start, end] = token.image.split(':')
        const startAddress = rowAddressFromString(start, baseAddress, this.resolveSheetReference)
        const endAddress = rowAddressFromString(end, baseAddress, this.resolveSheetReference)
        if (startAddress === undefined || endAddress === undefined) {
          hash = hash.concat('!REF')
        } else {
          hash = hash.concat(startAddress.hash(true), ':', endAddress.hash(true))
        }
      } else {
        hash = hash.concat(token.image)
      }
      idx++
    }
    return hash
  }

  public rememberNewAst(ast: Ast): Ast {
    const hash = this.computeHashFromAst(ast)
    return this.cache.maybeSetAndThenGet(hash, ast)
  }

  public computeHashFromAst(ast: Ast): string {
    return '=' + this.computeHashOfAstNode(ast)
  }

  private computeHashOfAstNode(ast: Ast): string {
    switch (ast.type) {
      case AstNodeType.EMPTY: {
        return ast.leadingWhitespace || ''
      }
      case AstNodeType.NUMBER: {
        return imageWithWhitespace(formatNumber(ast.value, this.config.decimalSeparator), ast.leadingWhitespace)
      }
      case AstNodeType.STRING: {
        return imageWithWhitespace('"' + ast.value + '"', ast.leadingWhitespace)
      }
      case AstNodeType.NAMED_EXPRESSION: {
        return imageWithWhitespace(ast.expressionName, ast.leadingWhitespace)
      }
      case AstNodeType.FUNCTION_CALL: {
        const args = ast.args.map((arg) => this.computeHashOfAstNode(arg)).join(this.config.functionArgSeparator)
        const rightPart = ast.procedureName + '(' + args + imageWithWhitespace(')', ast.internalWhitespace)
        return imageWithWhitespace(rightPart, ast.leadingWhitespace)
      }
      case AstNodeType.CELL_REFERENCE: {
        return imageWithWhitespace(ast.reference.hash(true), ast.leadingWhitespace)
      }
      case AstNodeType.COLUMN_RANGE:
      case AstNodeType.ROW_RANGE:
      case AstNodeType.CELL_RANGE: {
        const start = ast.start.hash(ast.sheetReferenceType !== RangeSheetReferenceType.RELATIVE)
        const end = ast.end.hash(ast.sheetReferenceType === RangeSheetReferenceType.BOTH_ABSOLUTE)
        return imageWithWhitespace(start + ':' + end, ast.leadingWhitespace)
      }
      case AstNodeType.MINUS_UNARY_OP: {
        return imageWithWhitespace('-' + this.computeHashOfAstNode(ast.value), ast.leadingWhitespace)
      }
      case AstNodeType.PLUS_UNARY_OP: {
        return imageWithWhitespace('+' + this.computeHashOfAstNode(ast.value), ast.leadingWhitespace)
      }
      case AstNodeType.PERCENT_OP: {
        return this.computeHashOfAstNode(ast.value) + imageWithWhitespace('%', ast.leadingWhitespace)
      }
      case AstNodeType.ERROR: {
        const image = this.config.translationPackage.getErrorTranslation(
          ast.error ? ast.error.type : ErrorType.ERROR
        )
        return imageWithWhitespace(image, ast.leadingWhitespace) + ParserWithCaching.errorMessageHashSuffix(ast.error)
      }
      case AstNodeType.ERROR_WITH_RAW_INPUT: {
        return imageWithWhitespace(ast.rawInput, ast.leadingWhitespace)
      }
      case AstNodeType.ARRAY: {
        const args = ast.args.map(row => row.map(val => this.computeHashOfAstNode(val)).join(',')).join(';')
        return imageWithWhitespace('{' + args + imageWithWhitespace('}', ast.internalWhitespace), ast.leadingWhitespace)
      }
      case AstNodeType.PARENTHESIS: {
        const expression = this.computeHashOfAstNode(ast.expression)
        const rightPart = '(' + expression + imageWithWhitespace(')', ast.internalWhitespace)
        return imageWithWhitespace(rightPart, ast.leadingWhitespace)
      }
      default: {
        return this.computeHashOfAstNode(ast.left) + imageWithWhitespace(binaryOpTokenMap[ast.type], ast.leadingWhitespace) + this.computeHashOfAstNode(ast.right)
      }
    }
  }

  public bindWhitespacesToTokens(tokens: IToken[]): ExtendedToken[] {
    const processedTokens: ExtendedToken[] = []

    const first = tokens[0]
    if (!tokenMatcher(first, this.lexerConfig.WhiteSpace)) {
      processedTokens.push(first)
    }

    for (let i = 1; i < tokens.length; ++i) {
      const current = tokens[i] as ExtendedToken
      if (tokenMatcher(current, this.lexerConfig.WhiteSpace)) {
        continue
      }

      const previous = tokens[i - 1]
      if (tokenMatcher(previous, this.lexerConfig.WhiteSpace)) {
        current.leadingWhitespace = previous
      }
      processedTokens.push(current)
    }

    return processedTokens
  }

  public tokenizeFormula(text: string): ILexingResult {
    return this.lexer.tokenizeFormula(text)
  }
}
