/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange, AbsoluteColumnRange, AbsoluteRowRange} from '../AbsoluteCellRange'
import {ArraySizePredictor} from '../ArraySize'
import {ArrayValue, ErroredArray, NotComputedArray} from '../ArrayValue'
import {CellError, ErrorType, isColOrRowInvalid} from '../Cell'
import {Config} from '../Config'
import {EvaluationPass} from '../EvaluationPass'
import {DateTimeHelper} from '../DateTimeHelper'
import {DependencyGraph} from '../DependencyGraph'
import {FormulaVertex} from '../DependencyGraph/FormulaVertex'
import {ErrorMessage} from '../error-message'
import {FunctionCallLicenseGate} from '../license/FunctionCallLicenseGate'
import {ColumnSearchStrategy} from '../Lookup/SearchStrategy'
import {Maybe} from '../Maybe'
import {NamedExpressions} from '../NamedExpressions'
// noinspection TypeScriptPreferShortImport
import {Ast, AstNodeType, CellRangeAst, ColumnRangeAst, ProcedureAst, RowRangeAst} from '../parser/Ast'
import {Serialization} from '../Serialization'
import {Statistics} from '../statistics/Statistics'
import {
  ArithmeticHelper,
  coerceRangeToScalar,
  coerceScalarToString,
  coerceToRange,
  fixNegativeZero,
  isNumberOverflow
} from './ArithmeticHelper'
import {CriterionBuilder} from './Criterion'
import {FunctionRegistry} from './FunctionRegistry'
import {InterpreterState} from './InterpreterState'
import {FunctionPluginDefinition} from './plugin/FunctionPlugin'
import {
  cloneNumber,
  EmptyValue,
  getRawValue,
  InternalScalarValue,
  InterpreterValue,
  isExtendedNumber,
} from './InterpreterValue'
import {SimpleRangeValue} from '../SimpleRangeValue'
import { AddressWithSheet } from '../parser/Address'

export class Interpreter {
  public readonly criterionBuilder: CriterionBuilder
  /**
   * Context of the formula evaluation in progress, set by the Evaluator. Undefined outside of evaluation passes
   * (e.g., in calculateFormula).
   */
  public evaluationPass?: EvaluationPass

  /** Decides which function calls the license stops; see {@link FunctionCallLicenseGate}. */
  private readonly functionCallLicenseGate: FunctionCallLicenseGate

  constructor(
    public readonly config: Config,
    public readonly dependencyGraph: DependencyGraph,
    public readonly columnSearch: ColumnSearchStrategy,
    public readonly stats: Statistics,
    public readonly arithmeticHelper: ArithmeticHelper,
    public readonly functionRegistry: FunctionRegistry,
    private readonly namedExpressions: NamedExpressions,
    public readonly serialization: Serialization,
    public readonly arraySizePredictor: ArraySizePredictor,
    public readonly dateTimeHelper: DateTimeHelper
  ) {
    this.functionRegistry.initializePlugins(this)
    this.criterionBuilder = new CriterionBuilder(config)
    this.functionCallLicenseGate = new FunctionCallLicenseGate(config, functionRegistry)
  }

  /**
   * Checks whether a function is implemented by a specific plugin in this interpreter's engine instance.
   *
   * @param {string} functionId - The canonical function identifier.
   * @param {FunctionPluginDefinition} plugin - The plugin class to compare with the registered implementation.
   * @returns {boolean} `true` when the function is implemented by the given plugin class.
   * @internal
   */
  public isFunctionImplementedBy(functionId: string, plugin: FunctionPluginDefinition): boolean {
    return this.functionRegistry.getFunctionPlugin(functionId) === plugin
  }

  public evaluateAst(ast: Ast, state: InterpreterState): InterpreterValue {
    return this.postprocess(this.evaluateAstWithoutPostprocessing(ast, state), ast, state)
  }

  /**
   * Evaluates the argument of a function that uses a reference, not the values of its cells: ROW, COLUMN, ROWS,
   * COLUMNS, SHEET, SHEETS, FORMULATEXT and ISFORMULA. A function in the argument is called with
   * {@link InterpreterState.referenceExpected} set, and the reference it returns, e.g., from INDIRECT, is not reduced
   * to the value of its cell even if it has one cell. Any other value is the same as from {@link evaluateAst}.
   */
  public evaluateReference(ast: Ast, state: InterpreterState): InterpreterValue {
    if (ast.type !== AstNodeType.FUNCTION_CALL) {
      return this.evaluateAst(ast, state)
    }
    const value = this.callFunction(ast, state, true)
    return value instanceof SimpleRangeValue && !value.isAdHoc() ? value : this.postprocess(value, ast, state)
  }

  /**
   * Calculates cell value from formula abstract syntax tree
   *
   * @param {Ast} ast - abstract syntax tree of formula
   * @param {InterpreterState} state - interpreter state
   */
  private evaluateAstWithoutPostprocessing(ast: Ast, state: InterpreterState): InterpreterValue {
    switch (ast.type) {
      case AstNodeType.EMPTY: {
        return EmptyValue
      }
      case AstNodeType.CELL_REFERENCE: {
        const address = ast.reference.toSimpleCellAddress(state.formulaAddress)

        if (isColOrRowInvalid(address)) {
          return new CellError(ErrorType.REF, ErrorMessage.BadRef)
        }

        if (!this.isSheetValid(ast.reference)) {
          return new CellError(ErrorType.REF, ErrorMessage.SheetRef)
        }

        return this.dependencyGraph.getCellValue(address)
      }
      case AstNodeType.NUMBER:
      case AstNodeType.STRING: {
        return ast.value
      }
      case AstNodeType.CONCATENATE_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.concatOp, leftResult, rightResult, state)
      }
      case AstNodeType.EQUALS_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.equalOp, leftResult, rightResult, state)
      }
      case AstNodeType.NOT_EQUAL_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.notEqualOp, leftResult, rightResult, state)
      }
      case AstNodeType.GREATER_THAN_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.greaterThanOp, leftResult, rightResult, state)
      }
      case AstNodeType.LESS_THAN_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.lessThanOp, leftResult, rightResult, state)
      }
      case AstNodeType.GREATER_THAN_OR_EQUAL_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.greaterThanOrEqualOp, leftResult, rightResult, state)
      }
      case AstNodeType.LESS_THAN_OR_EQUAL_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.lessThanOrEqualOp, leftResult, rightResult, state)
      }
      case AstNodeType.PLUS_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.plusOp, leftResult, rightResult, state)
      }
      case AstNodeType.MINUS_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.minusOp, leftResult, rightResult, state)
      }
      case AstNodeType.TIMES_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.timesOp, leftResult, rightResult, state)
      }
      case AstNodeType.POWER_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.powerOp, leftResult, rightResult, state)
      }
      case AstNodeType.DIV_OP: {
        const leftResult = this.evaluateAst(ast.left, state)
        const rightResult = this.evaluateAst(ast.right, state)
        return this.binaryRangeWrapper(this.divOp, leftResult, rightResult, state)
      }
      case AstNodeType.PLUS_UNARY_OP: {
        const result = this.evaluateAst(ast.value, state)
        return this.unaryRangeWrapper(this.unaryPlusOp, result, state)
      }
      case AstNodeType.MINUS_UNARY_OP: {
        const result = this.evaluateAst(ast.value, state)
        return this.unaryRangeWrapper(this.unaryMinusOp, result, state)
      }
      case AstNodeType.PERCENT_OP: {
        const result = this.evaluateAst(ast.value, state)
        return this.unaryRangeWrapper(this.percentOp, result, state)
      }
      case AstNodeType.FUNCTION_CALL: {
        return this.callFunction(ast, state, false)
      }
      case AstNodeType.NAMED_EXPRESSION: {
        const namedExpression = this.namedExpressions.nearestNamedExpression(ast.expressionName, state.formulaAddress.sheet)
        if (namedExpression) {
          return this.dependencyGraph.getCellValue(namedExpression.address)
        } else {
          return new CellError(ErrorType.NAME, ErrorMessage.NamedExpressionName(ast.expressionName))
        }
      }
      case AstNodeType.CELL_RANGE: {
        if (!this.isSheetValid(ast.start) || !this.isSheetValid(ast.end)) {
          return new CellError(ErrorType.REF, ErrorMessage.SheetRef)
        }

        if (!this.rangeSpansOneSheet(ast)) {
          return new CellError(ErrorType.REF, ErrorMessage.RangeManySheets)
        }

        const range = AbsoluteCellRange.fromCellRange(ast, state.formulaAddress)
        const arrayVertex = this.dependencyGraph.getArray(range)

        if (arrayVertex) {
          const array = arrayVertex.array
          if (array instanceof NotComputedArray) {
            throw new Error('Array should be already computed')
          } else if (array instanceof CellError) {
            return array
          } else if (array instanceof ArrayValue) {
            return SimpleRangeValue.fromRange(array.raw(), range, this.dependencyGraph)
          } else if (array instanceof ErroredArray) {
            // Read cell by cell, like a range that does not match a spill exactly.
            return SimpleRangeValue.onlyRange(range, this.dependencyGraph)
          } else {
            throw new Error('Unknown array')
          }
        }

        return SimpleRangeValue.onlyRange(range, this.dependencyGraph)
      }
      case AstNodeType.COLUMN_RANGE: {
        if (!this.isSheetValid(ast.start) || !this.isSheetValid(ast.end)) {
          return new CellError(ErrorType.REF, ErrorMessage.SheetRef)
        }

        if (!this.rangeSpansOneSheet(ast)) {
          return new CellError(ErrorType.REF, ErrorMessage.RangeManySheets)
        }
        const range = AbsoluteColumnRange.fromColumnRange(ast, state.formulaAddress)
        return SimpleRangeValue.onlyRange(range, this.dependencyGraph)
      }
      case AstNodeType.ROW_RANGE: {
        if (!this.isSheetValid(ast.start) || !this.isSheetValid(ast.end)) {
          return new CellError(ErrorType.REF, ErrorMessage.SheetRef)
        }

        if (!this.rangeSpansOneSheet(ast)) {
          return new CellError(ErrorType.REF, ErrorMessage.RangeManySheets)
        }
        const range = AbsoluteRowRange.fromRowRangeAst(ast, state.formulaAddress)
        return SimpleRangeValue.onlyRange(range, this.dependencyGraph)
      }
      case AstNodeType.PARENTHESIS: {
        return this.evaluateAst(ast.expression, state)
      }
      case AstNodeType.ARRAY: {
        let totalWidth: Maybe<number> = undefined
        const ret: InternalScalarValue[][] = []
        for (const astRow of ast.args) {
          let rowHeight: Maybe<number> = undefined
          const rowRet: InternalScalarValue[][] = []
          for (const astIt of astRow) {
            const arr = coerceToRange(this.evaluateAst(astIt, state))
            const height = arr.height()
            if (rowHeight === undefined) {
              rowHeight = height
              rowRet.push(...arr.data)
            } else if (rowHeight === height) {
              for (let i = 0; i < height; i++) {
                rowRet[i].push(...arr.data[i])
              }
            } else {
              return new CellError(ErrorType.REF, ErrorMessage.SizeMismatch)
            }
          }
          const width = rowRet[0].length
          if (totalWidth === undefined) {
            totalWidth = width
            ret.push(...rowRet)
          } else if (totalWidth === width) {
            ret.push(...rowRet)
          } else {
            return new CellError(ErrorType.REF, ErrorMessage.SizeMismatch)
          }
        }
        return SimpleRangeValue.onlyValues(ret)
      }
      case AstNodeType.ERROR_WITH_RAW_INPUT:
      case AstNodeType.ERROR: {
        // Written into the formula rather than produced by a function, so it keeps no origin.
        return ast.error.asOriginLocked()
      }
    }
  }

  /**
   * Applies to the value of an AST node the rules every value follows: a number that overflows becomes #NUM!, -0
   * becomes 0, a range of one cell becomes the value of that cell (except a range from INDIRECT whose cells are not
   * read yet; see below), and an error remembers the function or operator that produced it and the formula it comes
   * from.
   *
   * @param {InterpreterValue} value - the value of the node
   * @param {Ast} ast - the node, whose function or operator becomes the origin of an error
   * @param {InterpreterState} state - the state of the evaluation the node is part of
   */
  private postprocess(value: InterpreterValue, ast: Ast, state: InterpreterState): InterpreterValue {
    let val = value
    if (isExtendedNumber(val)) {
      if (isNumberOverflow(getRawValue(val))) {
        // Assigned rather than returned, so an overflow error reaches the same postprocessing
        // as every other result below and gets an origin and a root like anything else.
        val = new CellError(ErrorType.NUM, ErrorMessage.NaN)
      } else {
        val = cloneNumber(val, fixNegativeZero(getRawValue(val)))
      }
    }
    // A range of one cell from INDIRECT (a whole column of a sheet with one row) stays a range: a function that takes
    // a range treats it like the literal range written in the formula, e.g., SUM skips its text. An operator or a
    // function that takes a value gets the cell's value from coerceRangeToScalar, and the Evaluator reduces it when it
    // is the whole formula.
    if (val instanceof SimpleRangeValue && val.height() === 1 && val.width() === 1 && !val.hasPendingReadHook()) {
      [[val]] = val.data
    }
    if (val instanceof CellError) {
      val = stampOriginForAstNode(val, ast)
    }
    return wrapperForRootVertex(val, state.formulaVertex)
  }

  /**
   * Calls the function of a function call node, unless the license stops it or no function has that name.
   *
   * @param {ProcedureAst} ast - the function call
   * @param {InterpreterState} state - the state of the evaluation the call is part of
   * @param {boolean} referenceExpected - whether the caller uses the reference the function returns, not the values
   * of its cells; see {@link InterpreterState.referenceExpected}
   */
  private callFunction(ast: ProcedureAst, state: InterpreterState, referenceExpected: boolean): InterpreterValue {
    const licenseError = this.functionCallLicenseGate.stoppedCallError(ast.procedureName)
    if (licenseError !== undefined) {
      return licenseError
    }
    const pluginFunction = this.functionRegistry.getFunction(ast.procedureName)
    if (pluginFunction === undefined) {
      return new CellError(ErrorType.NAME, ErrorMessage.FunctionName(ast.procedureName))
    }
    const arraysFlag = state.arraysFlag || this.functionRegistry.isArrayFunction(ast.procedureName)
    return pluginFunction(ast, new InterpreterState(state.formulaAddress, arraysFlag, state.formulaVertex, referenceExpected))
  }

  /**
   * Sheet is valid if:
   * - sheet is undefined OR
   * - sheet is a named expressions store OR
   * - sheet exists in sheet mapping
   * - sheet is not a placeholder
   */
  private isSheetValid(address: AddressWithSheet): boolean {
    return address.sheet === undefined || address.sheet === NamedExpressions.SHEET_FOR_WORKBOOK_EXPRESSIONS || this.dependencyGraph.sheetMapping.hasSheetWithId(address.sheet, { includePlaceholders: false })
  }

  private rangeSpansOneSheet(ast: CellRangeAst | ColumnRangeAst | RowRangeAst): boolean {
    return ast.start.sheet === ast.end.sheet
  }

  private equalOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.eq, arg1, arg2)

  private notEqualOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.neq, arg1, arg2)

  private greaterThanOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.gt, arg1, arg2)

  private lessThanOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.lt, arg1, arg2)

  private greaterThanOrEqualOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.geq, arg1, arg2)

  private lessThanOrEqualOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.leq, arg1, arg2)

  private concatOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.concat,
      coerceScalarToString(arg1),
      coerceScalarToString(arg2)
    )

  private plusOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.addWithEpsilon,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg1),
      this.arithmeticHelper.coerceScalarToNumberOrError(arg2)
    )

  private minusOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(this.arithmeticHelper.subtract,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg1),
      this.arithmeticHelper.coerceScalarToNumberOrError(arg2)
    )

  private timesOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(
      this.arithmeticHelper.multiply,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg1),
      this.arithmeticHelper.coerceScalarToNumberOrError(arg2)
    )

  private powerOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(
      this.arithmeticHelper.pow,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg1),
      this.arithmeticHelper.coerceScalarToNumberOrError(arg2)
    )

  private divOp = (arg1: InternalScalarValue, arg2: InternalScalarValue): InternalScalarValue =>
    binaryErrorWrapper(
      this.arithmeticHelper.divide,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg1),
      this.arithmeticHelper.coerceScalarToNumberOrError(arg2)
    )

  private unaryMinusOp = (arg: InternalScalarValue): InternalScalarValue =>
    unaryErrorWrapper(this.arithmeticHelper.unaryMinus,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg))

  private percentOp = (arg: InternalScalarValue): InternalScalarValue =>
    unaryErrorWrapper(this.arithmeticHelper.unaryPercent,
      this.arithmeticHelper.coerceScalarToNumberOrError(arg))

  private unaryPlusOp = (arg: InternalScalarValue): InternalScalarValue => this.arithmeticHelper.unaryPlus(arg)

  private unaryRangeWrapper(op: (arg: InternalScalarValue) => InternalScalarValue, arg: InterpreterValue, state: InterpreterState): InterpreterValue {
    if (arg instanceof SimpleRangeValue && !state.arraysFlag) {
      arg = coerceRangeToScalar(arg, state) ?? new CellError(ErrorType.VALUE, ErrorMessage.ScalarExpected)
    }
    if (arg instanceof CellError) {
      return arg
    }
    if (arg instanceof SimpleRangeValue) {
      const newRaw = arg.data.map(
        (row) => row.map(op)
      )
      return SimpleRangeValue.onlyValues(newRaw)
    }

    return op(arg)
  }

  private binaryRangeWrapper(op: (arg1: InternalScalarValue, arg2: InternalScalarValue) => InternalScalarValue, arg1: InterpreterValue, arg2: InterpreterValue, state: InterpreterState): InterpreterValue {
    if (arg1 instanceof SimpleRangeValue && !state.arraysFlag) {
      arg1 = coerceRangeToScalar(arg1, state) ?? new CellError(ErrorType.VALUE, ErrorMessage.ScalarExpected)
    }
    if (arg1 instanceof CellError) {
      return arg1
    }
    if (arg2 instanceof SimpleRangeValue && !state.arraysFlag) {
      arg2 = coerceRangeToScalar(arg2, state) ?? new CellError(ErrorType.VALUE, ErrorMessage.ScalarExpected)
    }
    if (arg2 instanceof CellError) {
      return arg2
    }
    if (arg1 instanceof SimpleRangeValue || arg2 instanceof SimpleRangeValue) {
      if (!(arg1 instanceof SimpleRangeValue)) {
        if ((arg2 as SimpleRangeValue).isAdHoc()) {
          const raw2 = (arg2 as SimpleRangeValue).data
          for (let i = 0; i < raw2.length; i++) {
            for (let j = 0; j < raw2[0].length; j++) {
              raw2[i][j] = op(arg1, raw2[i][j])
            }
          }
          return SimpleRangeValue.onlyValues(raw2)
        } else {
          arg1 = SimpleRangeValue.fromScalar(arg1)
        }
      }
      if (!(arg2 instanceof SimpleRangeValue)) {
        if (arg1.isAdHoc()) {
          const raw1 = arg1.data
          for (let i = 0; i < raw1.length; i++) {
            for (let j = 0; j < raw1[0].length; j++) {
              raw1[i][j] = op(raw1[i][j], arg2)
            }
          }
          return SimpleRangeValue.onlyValues(raw1)
        } else {
          arg2 = SimpleRangeValue.fromScalar(arg2)
        }
      }
      if (arg1.width() === arg2.width() && arg1.height() === arg2.height()) {
        if (arg1.isAdHoc()) {
          const raw1 = arg1.data
          const raw2 = arg2.data
          for (let i = 0; i < raw1.length; i++) {
            for (let j = 0; j < raw1[0].length; j++) {
              raw1[i][j] = op(raw1[i][j], raw2[i][j])
            }
          }
          return SimpleRangeValue.onlyValues(raw1)
        }
        if (arg2.isAdHoc()) {
          const raw1 = arg1.data
          const raw2 = arg2.data
          for (let i = 0; i < raw1.length; i++) {
            for (let j = 0; j < raw1[0].length; j++) {
              raw2[i][j] = op(raw1[i][j], raw2[i][j])
            }
          }
          return SimpleRangeValue.onlyValues(raw2)
        }
      }
      const width = Math.max(arg1.width(), arg2.width())
      const height = Math.max(arg1.height(), arg2.height())
      const ret: InternalScalarValue[][] = Array(height)
      for (let i = 0; i < height; i++) {
        ret[i] = Array(width)
      }
      for (let i = 0; i < height; i++) {
        const i1 = (arg1.height() !== 1) ? i : 0
        const i2 = (arg2.height() !== 1) ? i : 0
        for (let j = 0; j < width; j++) {
          const j1 = (arg1.width() !== 1) ? j : 0
          const j2 = (arg2.width() !== 1) ? j : 0
          if (i1 < arg1.height() && i2 < arg2.height() && j1 < arg1.width() && j2 < arg2.width()) {
            ret[i][j] = op(arg1.data[i1][j1], arg2.data[i2][j2])
          } else {
            ret[i][j] = new CellError(ErrorType.NA, ErrorMessage.NoBroadcastValue)
          }
        }
      }
      return SimpleRangeValue.onlyValues(ret)
    }

    return op(arg1, arg2)
  }
}

function unaryErrorWrapper<T extends InterpreterValue>(op: (arg: T) => InternalScalarValue, arg: T | CellError): InternalScalarValue {
  if (arg instanceof CellError) {
    return arg
  } else {
    return op(arg)
  }
}

function binaryErrorWrapper<T extends InterpreterValue>(op: (arg1: T, arg2: T) => InternalScalarValue, arg1: T | CellError, arg2: T | CellError): InternalScalarValue {
  if (arg1 instanceof CellError) {
    return arg1
  } else if (arg2 instanceof CellError) {
    return arg2
  } else {
    return op(arg1, arg2)
  }
}

function wrapperForRootVertex(val: InterpreterValue, vertex?: FormulaVertex): InterpreterValue {
  if (val instanceof CellError && vertex !== undefined) {
    // A propagated error was read from another cell, so this cell is not its origin.
    return val.propagated ? val : val.attachRootVertex(vertex)
  }
  return val
}

/**
 * The name recorded as an error's `originFunction` when evaluating this AST node is what produced
 * it: the canonical function name for a call, or the operator as it is written in a formula, such
 * as `+`, `/`, `&` or `%`. Unary and binary minus are both `-`, and unary plus is `+`. Any other
 * node type returns undefined and leaves whatever origin the value already carries untouched;
 * an `ERROR` or `ERROR_WITH_RAW_INPUT` node instead locks its error with no origin at all.
 *
 * @param {Ast} ast - the node being evaluated
 */
function originNameForAstNode(ast: Ast): Maybe<string> {
  switch (ast.type) {
    case AstNodeType.FUNCTION_CALL:
      return ast.procedureName
    case AstNodeType.CONCATENATE_OP:
      return '&'
    case AstNodeType.EQUALS_OP:
      return '='
    case AstNodeType.NOT_EQUAL_OP:
      return '<>'
    case AstNodeType.GREATER_THAN_OP:
      return '>'
    case AstNodeType.LESS_THAN_OP:
      return '<'
    case AstNodeType.GREATER_THAN_OR_EQUAL_OP:
      return '>='
    case AstNodeType.LESS_THAN_OR_EQUAL_OP:
      return '<='
    case AstNodeType.PLUS_OP:
      return '+'
    case AstNodeType.MINUS_OP:
      return '-'
    case AstNodeType.TIMES_OP:
      return '*'
    case AstNodeType.POWER_OP:
      return '^'
    case AstNodeType.DIV_OP:
      return '/'
    case AstNodeType.PLUS_UNARY_OP:
      return '+'
    case AstNodeType.MINUS_UNARY_OP:
      return '-'
    case AstNodeType.PERCENT_OP:
      return '%'
    default:
      return undefined
  }
}

/**
 * Stamps the origin function on an error, once per evaluation.
 *
 * Placed in `postprocess`, the single postprocessing tail of `evaluateAst` and `evaluateReference`, rather than in
 * each `switch` case, so it
 * also catches the overflow guard's freshly-minted error, and so no case can be forgotten. Every
 * nested sub-expression runs its own `evaluateAst` first, so an inner error is always stamped
 * before an outer function could overwrite it — and `withOrigin` is a no-op once set anyway, as
 * it is for an error the formula contains as an error node, which is locked with no origin.
 *
 * @param {CellError} val - the error produced by this evaluation
 * @param {Ast} ast - the node being evaluated
 */
function stampOriginForAstNode(val: CellError, ast: Ast): CellError {
  const originName = originNameForAstNode(ast)
  return originName === undefined ? val : val.withOrigin(originName)
}
