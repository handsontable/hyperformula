/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

export interface TopSortResult<T> {
  sorted: T[],
  cycled: T[],
}

// node status life cycle: not visited -> ON_STACK -> PROCESSED -> POPPED
enum NodeVisitStatus {
  ON_STACK,
  PROCESSED,
  POPPED,
}

// the largest run id a stamp in an Int32Array can hold
const MAX_RUN_ID = 0x7fffffff

/**
 * Per-node state of the algorithm, kept between runs on the same graph.
 *
 * An entry belongs to the current run only when its stamp holds the run's id. A run therefore neither clears nor
 * fills the arrays, and costs time proportional to the nodes it visits; only a run that finds the graph larger than
 * the arrays, or exhausts the run ids, allocates new ones. A run writes the entries in no particular index order,
 * often from the highest id down: typed arrays are allocated whole, so that order costs nothing, while a plain array
 * filled that way is slow on some JavaScript engines.
 */
export class TopSortWorkspace {
  public statusStamp = new Int32Array(0)
  public nodeStatus = new Uint8Array(0)
  public enteredStamp = new Int32Array(0)
  public entranceTime = new Int32Array(0)
  public low = new Int32Array(0)
  public parent = new Int32Array(0)
  public inSCCStamp = new Int32Array(0)
  public sccNonSingletonStamp = new Int32Array(0)
  public shouldBeUpdatedStamp = new Int32Array(0)
  private runId = 0

  /**
   * Returns the number of node ids the arrays hold.
   */
  public get capacity(): number {
    return this.statusStamp.length
  }

  /**
   * Starts a run over node ids below `size` and returns its id.
   */
  public startRun(size: number): number {
    if (size > this.capacity) {
      this.allocate(Math.max(size, Math.ceil(this.capacity * 1.5)))
    } else if (this.runId === MAX_RUN_ID) {
      this.allocate(this.capacity)
    }
    this.runId++
    return this.runId
  }

  /**
   * Replaces the arrays with zeroed ones of the given capacity. Changes nothing if an allocation fails.
   */
  private allocate(capacity: number): void {
    const statusStamp = new Int32Array(capacity)
    const nodeStatus = new Uint8Array(capacity)
    const enteredStamp = new Int32Array(capacity)
    const entranceTime = new Int32Array(capacity)
    const low = new Int32Array(capacity)
    const parent = new Int32Array(capacity)
    const inSCCStamp = new Int32Array(capacity)
    const sccNonSingletonStamp = new Int32Array(capacity)
    const shouldBeUpdatedStamp = new Int32Array(capacity)
    this.statusStamp = statusStamp
    this.nodeStatus = nodeStatus
    this.enteredStamp = enteredStamp
    this.entranceTime = entranceTime
    this.low = low
    this.parent = parent
    this.inSCCStamp = inSCCStamp
    this.sccNonSingletonStamp = sccNonSingletonStamp
    this.shouldBeUpdatedStamp = shouldBeUpdatedStamp
    this.runId = 0
  }
}

/**
 * An algorithm class. Provides an iterative implementation of Tarjan's algorithm for finding strongly connected components
 */
export class TopSort<T> {
  private order: number[] = []
  private timeCounter: number = 0
  private readonly runId: number

  constructor(
    private nodesSparseArray: T[] = [],
    private edgesSparseArray: number[][] = [],
    private readonly workspace: TopSortWorkspace = new TopSortWorkspace(),
  ) {
    this.runId = workspace.startRun(nodesSparseArray.length)
  }

  /**
   * An iterative implementation of Tarjan's algorithm for finding strongly connected components.
   * Returns vertices in order of topological sort, but vertices that are on cycles are kept separate.
   *
   * @param modifiedNodes - seed for computation. During engine init run, all of the vertices of grap. In recomputation run, changed vertices.
   * @param operatingFunction - recomputes value of a node, and returns whether a change occurred
   * @param onCycle - action to be performed when node is on cycle
   */
  public getTopSortedWithSccSubgraphFrom(
    modifiedNodeIds: number[],
    operatingFunction: (node: T) => boolean,
    onCycle: (node: T) => void
  ): TopSortResult<T> {
    const modifiedNodeIdsReversed = modifiedNodeIds.reverse()
    modifiedNodeIdsReversed.forEach((id: number) => this.runDFS(id))
    return this.postprocess(modifiedNodeIdsReversed, onCycle, operatingFunction)
  }

  /**
   * Returns adjacent nodes of a given node.
   */
  private getAdjacentNodeIds(id: number): number[] {
    return this.edgesSparseArray[id].filter(adjacentId => adjacentId !== undefined && this.nodesSparseArray[adjacentId])
  }

  /**
   * Returns whether the current run has put a node on the DFS stack.
   */
  private isVisited(id: number): boolean {
    return this.workspace.statusStamp[id] === this.runId
  }

  /**
   * Sets the status of a node in the current run.
   */
  private setStatus(id: number, status: NodeVisitStatus): void {
    this.workspace.statusStamp[id] = this.runId
    this.workspace.nodeStatus[id] = status
  }

  /**
   * Runs DFS starting from a given node.
   */
  private runDFS(v: number) {
    if (this.isVisited(v)) {
      return
    }

    this.setStatus(v, NodeVisitStatus.ON_STACK)
    const DFSstack: number[] = [v]
    const SCCstack: number[] = []

    while (DFSstack.length > 0) {
      const u = DFSstack[DFSstack.length - 1]

      switch (this.workspace.nodeStatus[u]) {
        case NodeVisitStatus.ON_STACK: {
          this.handleOnStack(u, SCCstack, DFSstack)
          break
        }
        case NodeVisitStatus.PROCESSED: { // leaving this DFS subtree
          this.handleProcessed(u, SCCstack, DFSstack)
          break
        }
        case NodeVisitStatus.POPPED: { // it's a 'shadow' copy, we already processed this vertex and can ignore it
          DFSstack.pop()
          break
        }
        default: { // an id outside the workspace: stop instead of looping on a status that is never set
          throw new Error(`Node ${u} is not in the graph.`)
        }
      }
    }
  }

  /**
   * Handles a node that is on stack.
   */
  private handleOnStack(u: number, SCCstack: number[], DFSstack: number[]) {
    const workspace = this.workspace
    workspace.enteredStamp[u] = this.runId
    workspace.entranceTime[u] = this.timeCounter
    workspace.low[u] = this.timeCounter
    this.timeCounter++
    SCCstack.push(u)

    this.getAdjacentNodeIds(u).forEach((t: number) => {
      if (workspace.enteredStamp[t] !== this.runId) {
        DFSstack.push(t)
        workspace.parent[t] = u
        this.setStatus(t, NodeVisitStatus.ON_STACK)
      }
    })

    workspace.nodeStatus[u] = NodeVisitStatus.PROCESSED
  }

  /**
   * Handles a node that is already processed.
   */
  private handleProcessed(u: number, SCCstack: number[], DFSstack: number[]) {
    const workspace = this.workspace
    let uLow = workspace.entranceTime[u]

    this.getAdjacentNodeIds(u).forEach((t: number) => {
      if (workspace.inSCCStamp[t] === this.runId) {
        return
      }

      uLow = workspace.parent[t] === u ? Math.min(uLow, workspace.low[t]) : Math.min(uLow, workspace.entranceTime[t])
    })

    workspace.low[u] = uLow

    if (uLow === workspace.entranceTime[u]) {
      const currentSCC: number[] = []

      do {
        currentSCC.push(SCCstack[SCCstack.length - 1])
        SCCstack.pop()
      } while (currentSCC[currentSCC.length - 1] !== u)

      currentSCC.forEach((t) => {
        workspace.inSCCStamp[t] = this.runId
      })

      this.order.push(...currentSCC)

      if (currentSCC.length > 1) {
        currentSCC.forEach((t) => {
          workspace.sccNonSingletonStamp[t] = this.runId
        })
      }
    }

    DFSstack.pop()
    workspace.nodeStatus[u] = NodeVisitStatus.POPPED
  }

  /**
   * Postprocesses the result of Tarjan's algorithm.
   */
  private postprocess(modifiedNodeIds: number[], onCycle: (node: T) => void, operatingFunction: (node: T) => boolean) {
    const workspace = this.workspace
    const runId = this.runId

    modifiedNodeIds.forEach((t: number) => {
      workspace.shouldBeUpdatedStamp[t] = runId
    })

    const sorted: T[] = []
    const cycled: T[] = []
    this.order.reverse()

    this.order.forEach((t: number) => {
      const adjacentNodes = this.getAdjacentNodeIds(t)

      // The following line is a potential performance bottleneck.
      // Array.includes() is O(n) operation, which makes the whole algorithm O(n^2).
      // Idea for improvement: use Set<T>[] instead of number[][] for edgesSparseArray.
      if (workspace.sccNonSingletonStamp[t] === runId || adjacentNodes.includes(t)) {
        cycled.push(this.nodesSparseArray[t])
        onCycle(this.nodesSparseArray[t])
        adjacentNodes.forEach((s: number) => workspace.shouldBeUpdatedStamp[s] = runId)
      } else {
        sorted.push(this.nodesSparseArray[t])
        if (workspace.shouldBeUpdatedStamp[t] === runId && operatingFunction(this.nodesSparseArray[t])) {
          adjacentNodes.forEach((s: number) => workspace.shouldBeUpdatedStamp[s] = runId)
        }
      }
    })

    return {sorted, cycled}
  }
}
