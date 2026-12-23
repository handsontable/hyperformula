/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange} from '../../AbsoluteCellRange'
import {ArraySize, ArraySizePredictor} from '../../ArraySize'
import {CellError, ErrorType, SimpleCellAddress} from '../../Cell'
import {Config} from '../../Config'
import {DateTimeHelper} from '../../DateTimeHelper'
import {DependencyGraph} from '../../DependencyGraph'
import {ErrorMessage} from '../../error-message'
import {SearchStrategy} from '../../Lookup/SearchStrategy'
import {Maybe} from '../../Maybe'
import {Ast, AstNodeType, ProcedureAst} from '../../parser'
import {Serialization} from '../../Serialization'
import {
  ArithmeticHelper,
  coerceRangeToScalar,
  coerceScalarToBoolean,
  coerceScalarToString,
  coerceToRange,
  complex
} from '../ArithmeticHelper'
import {Interpreter} from '../Interpreter'
import {InterpreterState} from '../InterpreterState'
import {
  ExtendedNumber,
  FormatInfo,
  getRawValue,
  InternalScalarValue,
  InterpreterValue,
  isExtendedNumber,
  NumberType, RawInterpreterValue,
  RawNoErrorScalarValue,
  RawScalarValue
} from '../InterpreterValue'
import {SimpleRangeValue} from '../../SimpleRangeValue'

export interface ImplementedFunctions {
  [formulaId: string]: FunctionMetadata,
}

export interface FunctionMetadata {
  /**
   * Internal and engine.
   */
  parameters?: FunctionArgument[],

  /**
   * Internal.
   *
   * For functions with a variable number of arguments: sets how many last arguments can be repeated indefinitely.
   */
  repeatLastArgs?: number,

  /**
   * Internal.
   *
   * If set to `true`, ranges in the function's arguments are inlined to (possibly multiple) scalar arguments.
   */
  expandRanges?: boolean,

  /**
   * Internal.
   *
   * Return number value is packed into this subtype.
   */
  returnNumberType?: NumberType,

  /**
   * Engine.
   */
  method: string,

  /**
   * Engine.
   *
   * Name of the method that calculates the size of the result array. Not required for functions that never return an array.
   */
  sizeOfResultArrayMethod?: string,

  /**
   * Engine.
   *
   * If set to `true`, the function is volatile.
   */
  isVolatile?: boolean,

  /**
   * Engine.
   *
   * If set to `true`, the function gets recalculated with each sheet shape change
   * (e.g., when adding/removing rows or columns, or moving cells).
   */
  isDependentOnSheetStructureChange?: boolean,

  /**
   * Engine.
   *
   * If set to `true`, the function treats reference or range arguments as arguments that don't create dependency.
   *
   * Other arguments are properly evaluated.
   */
  doesNotNeedArgumentsToBeComputed?: boolean,

  /**
   * Engine.
   *
   * If set to `true`, the function enables the array arithmetic mode in its arguments and nested expressions.
   */
  enableArrayArithmeticForArguments?: boolean,

  /**
   * Internal.
   *
   * If set to `true`, prevents the function from ever being vectorized.
   *
   * Some functions do not allow vectorization: array-output, and special functions.
   */
  vectorizationForbidden?: boolean,

  /**
   * Engine.
   *
   * @deprecated since 3.1.0; Use `enableArrayArithmeticForArguments` instead.
   */
  arrayFunction?: boolean,

  /**
   * Engine.
   *
   * @deprecated since 3.1.0; Use `sizeOfResultArrayMethod` instead.
   */
  arraySizeMethod?: string,
}

export interface FunctionPluginDefinition {
  implementedFunctions: ImplementedFunctions,
  aliases?: { [formulaId: string]: string },

  new(interpreter: Interpreter): FunctionPlugin,
}

export enum FunctionArgumentType {

  /**
   * String type.
   */
  STRING = 'STRING',

  /**
   * Floating point type.
   */
  NUMBER = 'NUMBER',

  /**
   * Boolean type.
   */
  BOOLEAN = 'BOOLEAN',

  /**
   * Any non-range value.
   */
  SCALAR = 'SCALAR',

  /**
   * Any non-range, no-error type.
   */
  NOERROR = 'NOERROR',

  /**
   * Range type.
   */
  RANGE = 'RANGE',

  /**
   * Integer type.
   */
  INTEGER = 'INTEGER',

  /**
   * String representing complex number.
   */
  COMPLEX = 'COMPLEX',

  /**
   * Range or scalar.
   */
  ANY = 'ANY',
}

export interface FunctionArgument {
  argumentType: FunctionArgumentType,

  /**
   * If set to `true`, arguments need to be passed with full type information.
   * (e.g., for numbers: `Date` or `DateTime` or `Time` or `Currency` or `Percentage`)
   */
  passSubtype?: boolean,

  /**
   * If an argument is missing, its value defaults to `defaultValue`.
   */
  defaultValue?: InternalScalarValue | RawScalarValue,

  /**
   * If set to `true`:
   * if an argument is missing, and no `defaultValue` is set, the argument is `undefined` (instead of throwing an error).
   *
   * This is logically equivalent to setting `defaultValue` to `undefined`.
   */
  optionalArg?: boolean,

  /**
   * If set, numerical arguments need to be greater than or equal to `minValue`.
   */
  minValue?: number,

  /**
   * If set, numerical arguments need to be less than or equal to `maxValue`.
   */
  maxValue?: number,

  /**
   * If set, numerical arguments need to be less than `lessThan`.
   */
  lessThan?: number,

  /**
   * If set, numerical arguments need to be greater than `greaterThan`.
   */
  greaterThan?: number,

  /**
   * If set to `true`, an empty argument is treated as if the argument was not
   * provided at all — that is, it falls back to `defaultValue`.
   *
   * By default (`false`), an empty argument is coerced to the zero-value for its
   * type (`0` for numbers, `FALSE` for booleans, `""` for strings).
   *
   * | Formula          | `emptyAsDefault: false` (default) | `emptyAsDefault: true`        |
   * |------------------|-----------------------------------|-------------------------------|
   * | `ADDRESS(2,3)`   | uses `defaultValue` for 3rd arg   | uses `defaultValue` for 3rd arg |
   * | `ADDRESS(2,3,)`  | uses `0` for 3rd arg              | uses `defaultValue` for 3rd arg |
   *
   * Requires `defaultValue` to be set.
   */
  emptyAsDefault?: boolean,

  /**
   * If set to `true` on an optional argument (`optionalArg: true`), a syntactically empty argument is treated
   * as if the argument had not been provided at all: the function implementation receives `undefined`.
   *
   * This differs from {@link emptyAsDefault}, which substitutes `defaultValue`. It is the
   * only way to tell an empty argument slot (`=F(1,)`) apart from an argument whose value
   * is empty (`=F(1,"")`). `ADDRESS` uses it for `sheetName`: `=ADDRESS(2,3,1,FALSE(),)` returns
   * `R2C3`, while `=ADDRESS(2,3,1,FALSE(),"")` returns `!R2C3`.
   *
   * | Formula                      | `emptyAsAbsent: false` (default) | `emptyAsAbsent: true`   |
   * |------------------------------|----------------------------------|-------------------------|
   * | `ADDRESS(2,3,1,FALSE())`     | `undefined` for 5th arg          | `undefined` for 5th arg |
   * | `ADDRESS(2,3,1,FALSE(),)`     | `""` for 5th arg                 | `undefined` for 5th arg |
   * | `ADDRESS(2,3,1,FALSE(),"")`   | `""` for 5th arg                 | `""` for 5th arg        |
   *
   * Does not require `defaultValue`; it applies only when `defaultValue` is unset, so it
   * never competes with {@link emptyAsDefault}. On a required argument it has no effect: an
   * empty argument there is the zero value of its type, as without this option.
   */
  emptyAsAbsent?: boolean,
}

export type PluginFunctionType = (ast: ProcedureAst, state: InterpreterState) => InterpreterValue

export type PluginArraySizeFunctionType = (ast: ProcedureAst, state: InterpreterState) => ArraySize

export type FunctionPluginTypecheck<T> = {
  [K in keyof T]: T[K] extends PluginFunctionType | PluginArraySizeFunctionType ? T[K] : never
}

/**
 * Abstract class representing interpreter function plugin.
 * Plugin may contain multiple functions. Each function should be of type {@link PluginFunctionType} and needs to be
 * included in {@link implementedFunctions}
 */
export abstract class FunctionPlugin implements FunctionPluginTypecheck<FunctionPlugin> {
  /**
   * Dictionary containing functions implemented by specific plugin, along with function name translations.
   */
  public static implementedFunctions: ImplementedFunctions
  public static aliases?: { [formulaId: string]: string }
  protected readonly interpreter: Interpreter
  protected readonly dependencyGraph: DependencyGraph
  protected readonly columnSearch: SearchStrategy
  protected readonly config: Config
  protected readonly serialization: Serialization
  protected readonly arraySizePredictor: ArraySizePredictor
  protected readonly dateTimeHelper: DateTimeHelper
  protected readonly arithmeticHelper: ArithmeticHelper

  constructor(interpreter: Interpreter) {
    this.interpreter = interpreter
    this.dependencyGraph = interpreter.dependencyGraph
    this.columnSearch = interpreter.columnSearch
    this.config = interpreter.config
    this.serialization = interpreter.serialization
    this.arraySizePredictor = interpreter.arraySizePredictor
    this.dateTimeHelper = interpreter.dateTimeHelper
    this.arithmeticHelper = interpreter.arithmeticHelper
  }

  protected evaluateAst(ast: Ast, state: InterpreterState): InterpreterValue {
    return this.interpreter.evaluateAst(ast, state)
  }

  protected arraySizeForAst(ast: Ast, state: InterpreterState): ArraySize {
    return this.arraySizePredictor.checkArraySizeForAst(ast, state)
  }

  /**
   * Flattens the arguments into scalars, expanding any range into its values.
   *
   * The optional fourth element of each tuple is the index of the argument as written in the
   * formula that the scalar came from. Every value expanded out of one range keeps that range's
   * own index, so an error names the argument rather than its position in this flattened list:
   * `=AND(A1:A3,"x")` blames argument 1, not entry 3. An override that returns three-element
   * tuples still works; each value then counts as its own argument.
   */
  protected listOfScalarValues(asts: Ast[], state: InterpreterState): [InternalScalarValue, boolean, boolean, number?][] {
    const ret: [InternalScalarValue, boolean, boolean, number?][] = []
    asts.forEach((argAst, argumentIndex) => {
      const isSyntacticallyEmpty = argAst.type === AstNodeType.EMPTY
      const value = this.evaluateAst(argAst, state)
      if (value instanceof SimpleRangeValue) {
        for (const scalarValue of value.valuesFromTopLeftCorner()) {
          ret.push([scalarValue, true, isSyntacticallyEmpty, argumentIndex])
        }
      } else {
        ret.push([value, false, isSyntacticallyEmpty, argumentIndex])
      }
    })
    return ret
  }

  protected coerceScalarToNumberOrError = (arg: InternalScalarValue): ExtendedNumber | CellError => this.arithmeticHelper.coerceScalarToNumberOrError(arg)

  protected coerceScalarToNumberRejectingBooleans = (arg: InternalScalarValue): ExtendedNumber | CellError => this.arithmeticHelper.coerceScalarToNumberRejectingBooleans(arg)

  /**
   * Reads a number written directly in a formula, with an optional sign and any parentheses around it, such as `3`,
   * `+3`, `-3` or `(3)`, and, when `textAsNumber` is given, a text literal in the same places, such as `"3"` or
   * `+("3")`. A function whose result size depends on an argument uses it to predict that size before the formula is
   * evaluated.
   *
   * @param node - an argument of a function call
   * @param textAsNumber - reads a text literal as a number, or returns undefined when the text is not a number;
   * without it, text is not read
   * @returns the number, or undefined when the argument is anything else and its value is known only after evaluation,
   * or when `textAsNumber` does not read its text as a number
   */
  protected signedNumberLiteral(node: Ast, textAsNumber?: (text: string) => Maybe<number>): Maybe<number> {
    if (node.type === AstNodeType.PARENTHESIS) {
      return this.signedNumberLiteral(node.expression, textAsNumber)
    }
    if (node.type === AstNodeType.NUMBER) {
      return node.value
    }
    if (node.type === AstNodeType.STRING && textAsNumber !== undefined) {
      return textAsNumber(node.value)
    }
    if (node.type === AstNodeType.PLUS_UNARY_OP || node.type === AstNodeType.MINUS_UNARY_OP) {
      const operand = this.signedNumberLiteral(node.value, textAsNumber)
      if (operand === undefined) {
        return undefined
      }
      return node.type === AstNodeType.MINUS_UNARY_OP ? -operand : operand
    }
    return undefined
  }

  protected coerceToType(arg: InterpreterValue, coercedType: FunctionArgument, state: InterpreterState): Maybe<InterpreterValue | complex | RawNoErrorScalarValue> {
    let ret
    if (arg instanceof SimpleRangeValue) {
      switch (coercedType.argumentType) {
        case FunctionArgumentType.RANGE:
        case FunctionArgumentType.ANY:
          ret = arg
          break
        default: {
          const coerce = coerceRangeToScalar(arg, state)
          if (coerce === undefined) {
            return undefined
          }
          arg = coerce
        }
      }
    }
    if (!(arg instanceof SimpleRangeValue)) {
      switch (coercedType.argumentType) {
        case FunctionArgumentType.INTEGER:
        case FunctionArgumentType.NUMBER:
          // eslint-disable-next-line no-case-declarations
          const coerced = this.coerceScalarToNumberOrError(arg)
          if (!isExtendedNumber(coerced)) {
            ret = coerced
            break
          }
          // eslint-disable-next-line no-case-declarations
          const value = getRawValue(coerced)
          if (coercedType.maxValue !== undefined && value > coercedType.maxValue) {
            return new CellError(ErrorType.NUM, ErrorMessage.ValueLarge)
          }
          if (coercedType.minValue !== undefined && value < coercedType.minValue) {
            return new CellError(ErrorType.NUM, ErrorMessage.ValueSmall)
          }
          if (coercedType.lessThan !== undefined && value >= coercedType.lessThan) {
            return new CellError(ErrorType.NUM, ErrorMessage.ValueLarge)
          }
          if (coercedType.greaterThan !== undefined && value <= coercedType.greaterThan) {
            return new CellError(ErrorType.NUM, ErrorMessage.ValueSmall)
          }
          if (coercedType.argumentType === FunctionArgumentType.INTEGER && !Number.isInteger(value)) {
            return new CellError(ErrorType.NUM, ErrorMessage.IntegerExpected)
          }
          ret = coerced
          break
        case FunctionArgumentType.STRING:
          ret = coerceScalarToString(arg)
          break
        case FunctionArgumentType.BOOLEAN:
          ret = coerceScalarToBoolean(arg)
          break
        case FunctionArgumentType.SCALAR:
        case FunctionArgumentType.NOERROR:
        case FunctionArgumentType.ANY:
          ret = arg
          break
        case FunctionArgumentType.RANGE:
          if (arg instanceof CellError) {
            return arg
          }
          ret = coerceToRange(arg)
          break
        case FunctionArgumentType.COMPLEX:
          return this.arithmeticHelper.coerceScalarToComplex(getRawValue(arg))
      }
    }
    if (coercedType.passSubtype || ret === undefined) {
      return ret
    } else {
      return getRawValue(ret)
    }
  }

  /**
   * A method that should wrap the logic of every built-in function and custom function. It:
   * - Evaluates the function's arguments.
   * - Validates the number of arguments against the [`parameters` array](#function-options).
   * - Coerces the argument values to types set in the [`parameters` array](#argument-validation-options).
   * - Handles optional arguments and default values according to options set in the [`parameters` array](#argument-validation-options).
   * - Validates the function's arguments against the [argument validation options](#argument-validation-options).
   * - Duplicates the arguments according to the [`repeatLastArgs` option](#function-options).
   * - Handles the [array arithmetic mode](arrays.md#array-arithmetic-mode).
   * - Performs [function vectorization](arrays.md#passing-arrays-to-scalar-functions-vectorization).
   * - Performs [argument broadcasting](arrays.md#broadcasting).
   */
  protected runFunction = (
    args: Ast[],
    state: InterpreterState,
    metadata: FunctionMetadata,
    functionImplementation: (...arg: any) => InterpreterValue,
  ): RawInterpreterValue => {
    const evaluatedArguments = this.evaluateArguments(args, state, metadata)
    const argumentValues: InterpreterValue[] = evaluatedArguments.map(([value]) => value)
    const argumentIgnorableFlags = evaluatedArguments.map(([, ignorable]) => ignorable)
    const syntacticallyEmptyFlags = evaluatedArguments.map(([, , empty]) => empty)
    // Which argument each value came from. Identical to the position in this list unless a
    // range was expanded above; an override of `listOfScalarValues` or `evaluateArguments`
    // that returns three-element tuples yields undefined here, and the position is used.
    const sourceArgumentIndexes = evaluatedArguments.map(([, , , index]) => index)
    const argumentMetadata = this.buildMetadataForEachArgumentValue(argumentValues.length, metadata)
    const isVectorizationOn = state.arraysFlag && !metadata.vectorizationForbidden

    if (!this.isNumberOfArgumentValuesValid(argumentMetadata, argumentValues.length)) {
      return new CellError(ErrorType.NA, ErrorMessage.WrongArgNumber)
    }

    const [ resultArrayHeight, resultArrayWidth ] = isVectorizationOn ? this.calculateSizeOfVectorizedResultArray(argumentValues, argumentMetadata) : [ 1, 1 ]

    if (resultArrayHeight === 1 && resultArrayWidth === 1) {
      const vectorizedArguments = this.vectorizeAndBroadcastArgumentsIfNecessary(isVectorizationOn, argumentValues, argumentMetadata, 0, 0)
      return this.calculateSingleCellOfResultArray(state, vectorizedArguments, argumentMetadata, argumentIgnorableFlags, syntacticallyEmptyFlags, functionImplementation, metadata.returnNumberType, sourceArgumentIndexes)
    }

    const resultArray: InternalScalarValue[][] = [ ...Array(resultArrayHeight).keys() ].map(row =>
      [ ...Array(resultArrayWidth).keys() ].map(col => {
        const vectorizedArguments = this.vectorizeAndBroadcastArgumentsIfNecessary(isVectorizationOn, argumentValues, argumentMetadata, row, col)
        const result = this.calculateSingleCellOfResultArray(state, vectorizedArguments, argumentMetadata, argumentIgnorableFlags, syntacticallyEmptyFlags, functionImplementation, metadata.returnNumberType, sourceArgumentIndexes)

        if (result instanceof SimpleRangeValue) {
          throw new Error('Function returning array cannot be vectorized.')
        }

        return result
      })
    )

    return SimpleRangeValue.onlyValues(resultArray)
  }

  protected calculateSingleCellOfResultArray(
    state: InterpreterState,
    vectorizedArguments: Maybe<InterpreterValue>[],
    argumentsMetadata: FunctionArgument[],
    argumentIgnorableFlags: boolean[],
    syntacticallyEmptyFlags: boolean[],
    functionImplementation: (...arg: any) => InterpreterValue,
    returnNumberType: NumberType | undefined,
    sourceArgumentIndexes: Maybe<number>[] = [],
  ): RawInterpreterValue {
    const coercedArguments = this.coerceArgumentsToRequiredTypes(state, vectorizedArguments, argumentsMetadata, argumentIgnorableFlags, syntacticallyEmptyFlags, sourceArgumentIndexes)

    if (coercedArguments instanceof CellError) {
      return coercedArguments
    }

    const functionCalculationResult = functionImplementation(...(coercedArguments as any[]))
    return this.returnNumberWrapper(functionCalculationResult, returnNumberType) as RawInterpreterValue
  }

  protected coerceArgumentsToRequiredTypes(
    state: InterpreterState,
    vectorizedArguments: Maybe<InterpreterValue>[],
    argumentsMetadata: FunctionArgument[],
    argumentIgnorableFlags: boolean[],
    syntacticallyEmptyFlags: boolean[],
    sourceArgumentIndexes: Maybe<number>[] = [],
  ):  CellError | Maybe<InterpreterValue | complex | RawNoErrorScalarValue>[] {
    const coercedArguments: Maybe<InterpreterValue | complex | RawNoErrorScalarValue>[] = []
    // The argument as written in the formula. It equals the position in this loop only when no
    // range was expanded: a range counts as one argument, however many cells it covers.
    const writtenArgumentIndex = (i: number): number => sourceArgumentIndexes[i] ?? i

    for (let i = 0; i < argumentsMetadata.length; i++) {
      const argumentMetadata = argumentsMetadata[i]
      const rawArg = vectorizedArguments[i]
      const emptySlotIsAbsent = syntacticallyEmptyFlags[i]
        && argumentMetadata?.emptyAsAbsent === true
        && argumentMetadata?.optionalArg === true
        && argumentMetadata?.defaultValue === undefined
      const argumentValue = rawArg === undefined || emptySlotIsAbsent
        ? argumentMetadata?.defaultValue
        : (syntacticallyEmptyFlags[i] && argumentMetadata?.emptyAsDefault && argumentMetadata?.defaultValue !== undefined)
          ? argumentMetadata.defaultValue
          : rawArg

      if (argumentValue === undefined) {
        coercedArguments.push(undefined)
        continue
      }

      const coercedValue = this.coerceToType(argumentValue, argumentMetadata, state)

      if (coercedValue === undefined && !argumentIgnorableFlags[i]) {
        return new CellError(ErrorType.VALUE, ErrorMessage.WrongType).withArgumentIndex(writtenArgumentIndex(i))
      }

      if (coercedValue instanceof CellError && argumentMetadata.argumentType !== FunctionArgumentType.SCALAR) {
        return coercedValue.withArgumentIndex(writtenArgumentIndex(i))
      }

      coercedArguments.push(coercedValue)
    }

    return coercedArguments
  }

  protected vectorizeAndBroadcastArgumentsIfNecessary(isVectorizationOn: boolean, argumentValues: InterpreterValue[], argumentMetadata: FunctionArgument[], row: number, col: number): Maybe<InterpreterValue>[] {
    return argumentValues.map((value, i) =>
      isVectorizationOn && this.isRangePassedAsAScalarArgument(value, argumentMetadata[i])
        ? this.vectorizeAndBroadcastRangeArgument(value, row, col)
        : value
    )
  }

  protected vectorizeAndBroadcastRangeArgument(argumentValue: SimpleRangeValue, rowNum: number, colNum: number): Maybe<InterpreterValue> {
    const targetRowNum = argumentValue.height() === 1 ? 0 : rowNum
    const targetColNum = argumentValue.width() === 1 ? 0 : colNum

    return argumentValue.data[targetRowNum]?.[targetColNum]
  }

  protected evaluateArguments(args: Ast[], state: InterpreterState, metadata: FunctionMetadata): [InterpreterValue, boolean, boolean, number?][] {
    return metadata.expandRanges
      ? this.listOfScalarValues(args, state)
      : args.map((ast, argumentIndex) => [this.evaluateAst(ast, state), false, ast.type === AstNodeType.EMPTY, argumentIndex])
  }

  protected buildMetadataForEachArgumentValue(numberOfArgumentValuesPassed: number, metadata: FunctionMetadata): FunctionArgument[] {
    const argumentsMetadata: FunctionArgument[] = metadata.parameters ? [ ...metadata.parameters ] : []
    const isRepeatLastArgsValid = metadata.repeatLastArgs !== undefined && Number.isInteger(metadata.repeatLastArgs) && metadata.repeatLastArgs > 0

    if (isRepeatLastArgsValid) {
      while (numberOfArgumentValuesPassed > argumentsMetadata.length) {
        argumentsMetadata.push(...argumentsMetadata.slice(argumentsMetadata.length - metadata.repeatLastArgs!))
      }
    }

    return argumentsMetadata
  }

  protected isNumberOfArgumentValuesValid(argumentsMetadata: FunctionArgument[], numberOfArgumentValuesPassed: number): boolean {
    if (numberOfArgumentValuesPassed > argumentsMetadata.length) {
      return false
    }

    if (numberOfArgumentValuesPassed < argumentsMetadata.length) {
      const metadataForMissingArguments = argumentsMetadata.slice(numberOfArgumentValuesPassed)
      const areMissingArgumentsOptional = metadataForMissingArguments.every(argMetadata => argMetadata?.optionalArg || argMetadata?.defaultValue !== undefined)
      return areMissingArgumentsOptional
    }

    return true
  }

  protected calculateSizeOfVectorizedResultArray(argumentValues: InterpreterValue[], argumentMetadata: FunctionArgument[]): [ number, number ] {
    const argumentsThatRequireVectorization = argumentValues
      .filter((value, i) => this.isRangePassedAsAScalarArgument(value, argumentMetadata[i])) as SimpleRangeValue[]

    const height = Math.max(1, ...argumentsThatRequireVectorization.map(val => val.height()))
    const width = Math.max(1, ...argumentsThatRequireVectorization.map(val => val.width()))

    return [ height, width ]
  }

  protected isRangePassedAsAScalarArgument(argumentValue: Maybe<InterpreterValue>, argumentMetadata: Maybe<FunctionArgument>): argumentValue is SimpleRangeValue {
    if (argumentValue == null || argumentMetadata == null) {
      return false
    }

    return argumentValue instanceof SimpleRangeValue
      && !([ FunctionArgumentType.RANGE, FunctionArgumentType.ANY ] as FunctionArgumentType[]).includes(argumentMetadata.argumentType)
  }

  protected runFunctionWithReferenceArgument = (
    args: Ast[],
    state: InterpreterState,
    metadata: FunctionMetadata,
    noArgCallback: () => InternalScalarValue,
    referenceCallback: (reference: SimpleCellAddress) => InternalScalarValue,
    nonReferenceCallback: (...arg: any) => InternalScalarValue = () => new CellError(ErrorType.NA, ErrorMessage.CellRefExpected)
  ) => {
    if (args.length === 0) {
      return this.returnNumberWrapper(noArgCallback(), metadata.returnNumberType)
    } else if (args.length > 1) {
      return new CellError(ErrorType.NA, ErrorMessage.WrongArgNumber)
    }
    let arg = args[0]

    while (arg.type === AstNodeType.PARENTHESIS) {
      arg = arg.expression
    }

    let cellReference: Maybe<SimpleCellAddress>

    if (arg.type === AstNodeType.CELL_REFERENCE) {
      cellReference = arg.reference.toSimpleCellAddress(state.formulaAddress)
    } else if (arg.type === AstNodeType.CELL_RANGE || arg.type === AstNodeType.COLUMN_RANGE || arg.type === AstNodeType.ROW_RANGE) {
      try {
        cellReference = AbsoluteCellRange.fromAst(arg, state.formulaAddress).start
      } catch (e) {
        return new CellError(ErrorType.REF, ErrorMessage.CellRefExpected)
      }
    }

    if (cellReference !== undefined) {
      return this.returnNumberWrapper(referenceCallback(cellReference), metadata.returnNumberType)
    }

    return this.runFunction(args, state, metadata, nonReferenceCallback)
  }

  protected metadata(name: string): FunctionMetadata {
    const params = (this.constructor as FunctionPluginDefinition).implementedFunctions[name]
    if (params !== undefined) {
      return params
    }
    throw new Error(`No metadata for function ${name}.`)
  }

  protected returnNumberWrapper<T>(val: T | ExtendedNumber, type?: NumberType, format?: FormatInfo): T | ExtendedNumber {
    if (type !== undefined && isExtendedNumber(val)) {
      return this.arithmeticHelper.ExtendedNumberFactory(getRawValue(val), {type, format})
    } else {
      return val
    }
  }
}
