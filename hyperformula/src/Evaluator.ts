/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange} from './AbsoluteCellRange'
import {absolutizeDependencies} from './absolutizeDependencies'
import {CellError, ErrorType, SimpleCellAddress} from './Cell'
import {Config} from './Config'
import {ContentChanges} from './ContentChanges'
import {ArrayFormulaVertex, DependencyGraph, RangeVertex, Vertex} from './DependencyGraph'
import {FormulaVertex} from './DependencyGraph/FormulaVertex'
import {TopSortPass} from './DependencyGraph/Graph'
import {NodeProcessingResult} from './DependencyGraph/TopSort'
import {ErrorMessage} from './error-message'
import {EvaluationPass} from './EvaluationPass'
import {EVALUATION_DEFERRED} from './interpreter/EvaluationDeferred'
import {Interpreter} from './interpreter/Interpreter'
import {InterpreterState} from './interpreter/InterpreterState'
import {EmptyValue, getRawValue, InterpreterValue} from './interpreter/InterpreterValue'
import {SimpleRangeValue} from './SimpleRangeValue'
import {LazilyTransformingAstService} from './LazilyTransformingAstService'
import {ColumnSearchStrategy} from './Lookup/SearchStrategy'
import {Maybe} from './Maybe'
import {Ast, RelativeDependency} from './parser'
import {Statistics, StatType} from './statistics'

export class Evaluator {

  constructor(
    private readonly config: Config,
    private readonly stats: Statistics,
    public readonly interpreter: Interpreter,
    private readonly lazilyTransformingAstService: LazilyTransformingAstService,
    private readonly dependencyGraph: DependencyGraph,
    private readonly columnSearch: ColumnSearchStrategy,
  ) {
  }

  public run(): void {
    // Recording runtime dependencies, and letting a formula wait for a cell, costs every formula, and only formulas
    // that call INDIRECT need it. Until one is added, run() and partialRun() evaluate in a plain topological order.
    if (!this.dependencyGraph.mayHaveRuntimeDependencies()) {
      this.stats.measure(StatType.EVALUATION, () => {
        const {sorted, cycled} = this.dependencyGraph.topSortWithScc()
        cycled.forEach((vertex: Vertex) => this.setCycleErrorOnInitialRun(vertex))
        sorted.forEach((vertex: Vertex) => {
          if (vertex instanceof FormulaVertex) {
            const address = vertex.getAddress(this.lazilyTransformingAstService)
            const newCellValue = this.recomputeFormulaVertexValueWithoutRuntimeDependencies(vertex, address)
            this.columnSearch.add(getRawValue(newCellValue), address)
          } else if (vertex instanceof RangeVertex) {
            vertex.clearCache()
          }
        })
      })
      return
    }
    this.stats.measure(StatType.EVALUATION, () => {
      this.evaluateInPasses(this.dependencyGraph.graph.getNodes(),
        (vertex: Vertex, pass: EvaluationPass) => this.computeVertexOnInitialRun(vertex, pass),
        (vertex: Vertex) => this.setCycleErrorOnInitialRun(vertex),
      )
    })
  }

  public partialRun(vertices: Vertex[]): ContentChanges {
    const changes = ContentChanges.empty()

    if (!this.dependencyGraph.mayHaveRuntimeDependencies()) {
      this.stats.measure(StatType.EVALUATION, () => {
        this.dependencyGraph.graph.getTopSortedWithSccSubgraphFromWithoutDeferral(vertices,
          (vertex: Vertex) => this.recomputeVertexWithoutRuntimeDependencies(vertex, changes),
          (vertex: Vertex) => this.processVertexOnCycle(vertex, changes),
        )
      })
      return changes
    }
    this.stats.measure(StatType.EVALUATION, () => {
      this.evaluateInPasses(vertices,
        (vertex: Vertex, pass: EvaluationPass) => this.recomputeVertex(vertex, changes, pass),
        (vertex: Vertex) => this.processVertexOnCycle(vertex, changes),
      )
    })
    return changes
  }

  public runAndForget(ast: Ast, address: SimpleCellAddress, dependencies: RelativeDependency[]): InterpreterValue {
    const tmpRanges: RangeVertex[] = []
    for (const dep of absolutizeDependencies(dependencies, address)) {
      if (dep instanceof AbsoluteCellRange) {
        const range = dep
        if (this.dependencyGraph.getRange(range.start, range.end) === undefined) {
          const rangeVertex = new RangeVertex(range)
          this.dependencyGraph.rangeMapping.addOrUpdateVertex(rangeVertex)
          tmpRanges.push(rangeVertex)
        }
      }
    }
    const ret = this.evaluateAstToCellValue(ast, new InterpreterState(address, this.config.useArrayArithmetic))

    tmpRanges.forEach((rangeVertex) => {
      this.dependencyGraph.rangeMapping.removeVertexIfExists(rangeVertex)
    })

    return ret
  }

  /**
   * Evaluates the graph starting from the seeds.
   *
   * A formula that reads a cell which is not current yet (see {@link EVALUATION_DEFERRED}) requests that cell. The sort
   * computes the cell, and the pending cells it depends on, right away and then retries the formula, all in the same pass.
   *
   * A formula on a cycle loses its runtime dependencies and is recomputed once more, in another pass, so that a formula
   * that no longer reads a cell on the cycle can leave it. If it reads one again, it keeps #CYCLE!.
   */
  private evaluateInPasses(
    seeds: Vertex[],
    operatingFunction: (vertex: Vertex, pass: EvaluationPass) => NodeProcessingResult,
    onCycle: (vertex: Vertex) => void,
  ): void {
    const retriedAfterCycle = new Set<FormulaVertex>()
    let nextSeeds = seeds

    while (nextSeeds.length > 0) {
      const retrySeeds: Vertex[] = []
      let evaluationPass: Maybe<EvaluationPass> = undefined
      this.dependencyGraph.graph.getTopSortedWithSccSubgraphFrom(nextSeeds,
        (vertex: Vertex, topSortPass: TopSortPass<Vertex>) => {
          evaluationPass = evaluationPass ?? new EvaluationPass(this.dependencyGraph, topSortPass)
          return operatingFunction(vertex, evaluationPass)
        },
        (vertex: Vertex) => {
          onCycle(vertex)
          if (vertex instanceof FormulaVertex && !retriedAfterCycle.has(vertex) && this.dependencyGraph.clearRuntimeDependencies(vertex)) {
            retriedAfterCycle.add(vertex)
            retrySeeds.push(vertex)
          }
        },
      )
      nextSeeds = retrySeeds
    }
    this.dependencyGraph.removeUnusedRuntimeVertices()
  }

  /**
   * Computes the value of a vertex during the initial evaluation of the whole graph.
   */
  private computeVertexOnInitialRun(vertex: Vertex, pass: EvaluationPass): NodeProcessingResult {
    if (vertex instanceof FormulaVertex) {
      const address = vertex.getAddress(this.lazilyTransformingAstService)
      const previousValue = vertex.valueOrUndef()
      const newCellValue = this.recomputeFormulaVertexValue(vertex, address, pass)
      if (newCellValue === undefined) {
        return NodeProcessingResult.DEFERRED
      }
      if (previousValue === undefined) {
        this.columnSearch.add(getRawValue(newCellValue), address)
      } else {
        // recomputed in a retry pass after a cycle
        this.columnSearch.change(getRawValue(previousValue), getRawValue(newCellValue), address)
      }
    } else if (vertex instanceof RangeVertex) {
      vertex.clearCache()
    }
    return NodeProcessingResult.CHANGED
  }

  /**
   * Sets the cycle error on a vertex that is part of a cycle, during the initial evaluation of the whole graph.
   */
  private setCycleErrorOnInitialRun(vertex: Vertex): void {
    if (vertex instanceof FormulaVertex) {
      vertex.setCellValue(new CellError(ErrorType.CYCLE, ErrorMessage.CircularReference, vertex))
    }
  }

  /**
   * Recalculates the value of a single vertex assuming its dependencies have already been recalculated
   */
  private recomputeVertex(vertex: Vertex, changes: ContentChanges, pass: EvaluationPass): NodeProcessingResult {
    if (vertex instanceof FormulaVertex) {
      const address = vertex.getAddress(this.lazilyTransformingAstService)
      const currentValue = vertex.isComputed() ? vertex.getCellValue() : undefined
      const newCellValue = this.recomputeFormulaVertexValue(vertex, address, pass)
      if (newCellValue === undefined) {
        return NodeProcessingResult.DEFERRED
      }
      return this.recordChange(currentValue, newCellValue, address, changes) ? NodeProcessingResult.CHANGED : NodeProcessingResult.UNCHANGED
    } else if (vertex instanceof RangeVertex) {
      vertex.clearCache()
      return NodeProcessingResult.CHANGED
    } else {
      return NodeProcessingResult.CHANGED
    }
  }

  /**
   * Like {@link recomputeVertex}, while no formula can have runtime dependencies: no formula waits for a cell. Returns
   * true if the vertices that depend on this one must be recomputed.
   */
  private recomputeVertexWithoutRuntimeDependencies(vertex: Vertex, changes: ContentChanges): boolean {
    if (vertex instanceof FormulaVertex) {
      const currentValue = vertex.isComputed() ? vertex.getCellValue() : undefined
      const address = vertex.getAddress(this.lazilyTransformingAstService)
      const newCellValue = this.recomputeFormulaVertexValueWithoutRuntimeDependencies(vertex, address)
      return this.recordChange(currentValue, newCellValue, address, changes)
    } else if (vertex instanceof RangeVertex) {
      vertex.clearCache()
      return true
    } else {
      return true
    }
  }

  /**
   * Evaluates a formula vertex and stores its value, while no formula can have runtime dependencies.
   */
  private recomputeFormulaVertexValueWithoutRuntimeDependencies(vertex: FormulaVertex, address: SimpleCellAddress): InterpreterValue {
    if (vertex instanceof ArrayFormulaVertex && this.hasNoSpaceForArray(vertex)) {
      return vertex.setNoSpace()
    }
    const formula = vertex.getFormula(this.lazilyTransformingAstService)
    return vertex.setCellValue(this.evaluateAstToCellValue(formula, new InterpreterState(address, this.config.useArrayArithmetic, vertex)))
  }

  /**
   * Records the new value of a recomputed formula in the changes and in the column search, if it differs from the
   * current one. Returns true if it does.
   */
  private recordChange(currentValue: Maybe<InterpreterValue>, newCellValue: InterpreterValue, address: SimpleCellAddress, changes: ContentChanges): boolean {
    if (newCellValue === currentValue) {
      return false
    }
    changes.addChange(newCellValue, address)
    this.columnSearch.change(getRawValue(currentValue), getRawValue(newCellValue), address)
    return true
  }

  /**
   * Returns true if the array formula gets no space for its values: its size depends on a reference, or other cells
   * take up its range.
   */
  private hasNoSpaceForArray(vertex: ArrayFormulaVertex): boolean {
    return vertex.array.size.isRef || !this.dependencyGraph.isThereSpaceForArray(vertex)
  }

  /**
   * Processes a vertex that is part of a cycle in dependency graph
   */
  private processVertexOnCycle(vertex: Vertex, changes: ContentChanges): void {
    if (vertex instanceof RangeVertex) {
      vertex.clearCache()
    } else if (vertex instanceof FormulaVertex) {
      const address = vertex.getAddress(this.lazilyTransformingAstService)
      this.columnSearch.remove(getRawValue(vertex.valueOrUndef()), address)
      const error = new CellError(ErrorType.CYCLE, ErrorMessage.CircularReference, vertex)
      vertex.setCellValue(error)
      changes.addChange(error, address)
    }
  }

  /**
   * Evaluates a formula vertex and stores its value and runtime dependencies.
   *
   * @returns the new value, or undefined if the evaluation requested a cell that is not current yet, so the formula is
   * retried once that cell is computed
   */
  private recomputeFormulaVertexValue(vertex: FormulaVertex, address: SimpleCellAddress, evaluationPass: EvaluationPass): Maybe<InterpreterValue> {
    if (vertex instanceof ArrayFormulaVertex && this.hasNoSpaceForArray(vertex)) {
      this.dependencyGraph.clearRuntimeDependencies(vertex)
      return vertex.setNoSpace()
    }

    const formula = vertex.getFormula(this.lazilyTransformingAstService)
    let newCellValue: InterpreterValue
    evaluationPass.begin(vertex)
    this.interpreter.evaluationPass = evaluationPass
    try {
      newCellValue = this.evaluateAstToCellValue(formula, new InterpreterState(address, this.config.useArrayArithmetic, vertex))
    } catch (e) {
      this.dependencyGraph.keepRuntimeDependencies(vertex, evaluationPass.end())
      if (e === EVALUATION_DEFERRED) {
        return undefined
      }
      throw e
    } finally {
      this.interpreter.evaluationPass = undefined
    }

    if (evaluationPass.pullRequested) {
      // a function caught EVALUATION_DEFERRED, e.g., a custom function with a try/catch: the cell it requested is not
      // current yet, so neither is the value it returned
      this.dependencyGraph.keepRuntimeDependencies(vertex, evaluationPass.end())
      return undefined
    }

    this.dependencyGraph.commitRuntimeDependencies(vertex, evaluationPass.end())
    return vertex.setCellValue(newCellValue)
  }

  private evaluateAstToCellValue(ast: Ast, state: InterpreterState): InterpreterValue {
    let interpreterValue = this.interpreter.evaluateAst(ast, state)
    if (interpreterValue instanceof SimpleRangeValue) {
      // Formulas that read this cell later read the range's cells, so they become dependencies of this formula now
      interpreterValue.runBeforeRead()
      if (interpreterValue.width() !== 1 || interpreterValue.height() !== 1) {
        return interpreterValue
      }
      // a range of one cell from INDIRECT reaches here unreduced (see Interpreter.postprocess); as the whole formula,
      // it is its cell's value, like a literal range of one cell
      interpreterValue = interpreterValue.data[0][0]
    }
    if (interpreterValue === EmptyValue && this.config.evaluateNullToZero) {
      return 0
    }
    return interpreterValue
  }
}
