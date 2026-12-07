/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

export interface TopSortResult<T> {
  sorted: T[],
  cycled: T[],
}

/**
 * Outcome of processing a single node during a top-sort pass.
 */
export enum NodeProcessingResult {
  /** The node was recomputed and its value changed. */
  CHANGED = 'CHANGED',
  /** The node was recomputed and its value did not change. */
  UNCHANGED = 'UNCHANGED',
  /**
   * The node read a value that is not current yet, and requested that node with {@link TopSort.requestPull}.
   * It is recomputed again once the requested node is computed.
   */
  DEFERRED = 'DEFERRED',
}

// node status life cycle: undefined -> ON_STACK -> PROCESSED -> POPPED, then FINALIZED once processed in a pass that can defer nodes
enum NodeVisitStatus {
  ON_STACK,
  PROCESSED,
  POPPED,
  FINALIZED,
}

/**
 * An algorithm class. Provides an iterative implementation of Tarjan's algorithm for finding strongly connected components
 */
export class TopSort<T> {
  private entranceTime: number[] = []
  private low: number[] = []
  private parent: number[] = []
  private inSCC: boolean[] = []
  private nodeStatus: NodeVisitStatus[] = []
  private order: number[] = []
  private sccNonSingletons: boolean[] = []
  private onPullStack: boolean[] = []
  private pullIndex: number[] = []
  private pullLow: number[] = []
  private pullCounter: number = 0
  private readsItself: boolean[] = []
  private pendingPrecedents: Map<number, number[]> = new Map()
  private pullRequests: number[] = []
  /** Nodes a deferred node requested, still to be computed before it is retried. */
  private requested: Map<number, number[]> = new Map()
  private shouldBeUpdatedMapping: boolean[] = []
  private sorted: T[] = []
  private cycled: T[] = []
  private timeCounter: number = 0

  /**
   * @param nodesSparseArray - nodes by id
   * @param edgesSparseArray - ids of the dependents of each node, by id
   * @param precedentIds - ids of the nodes a node reads; used only for nodes pulled out of order
   */
  constructor(
    private nodesSparseArray: T[] = [],
    private edgesSparseArray: number[][] = [],
    private precedentIds: (id: number) => number[] = () => [],
  ) {
  }

  /**
   * An iterative implementation of Tarjan's algorithm for finding strongly connected components.
   * Returns vertices in order of topological sort, but vertices that are on cycles are kept separate.
   *
   * @param modifiedNodes - seed for computation. During engine init run, all of the vertices of grap. In recomputation run, changed vertices.
   * @param operatingFunction - recomputes value of a node, and returns the outcome
   * @param onCycle - action to be performed when node is on cycle
   */
  public getTopSortedWithSccSubgraphFrom(
    modifiedNodeIds: number[],
    operatingFunction: (node: T) => NodeProcessingResult,
    onCycle: (node: T) => void
  ): TopSortResult<T> {
    const modifiedNodeIdsReversed = modifiedNodeIds.reverse()
    modifiedNodeIdsReversed.forEach((id: number) => this.runDFS(id))
    return this.postprocess(modifiedNodeIdsReversed, onCycle, operatingFunction)
  }

  /**
   * Like {@link getTopSortedWithSccSubgraphFrom}, for passes in which no node can be deferred: processes the nodes in
   * topological order in one walk, without the bookkeeping that pulling a node out of order needs. That bookkeeping
   * costs every node, which is why the two walks are kept apart. The operating function returns whether the value of
   * the node changed.
   */
  public getTopSortedWithSccSubgraphFromWithoutDeferral(
    modifiedNodeIds: number[],
    operatingFunction: (node: T) => boolean,
    onCycle: (node: T) => void
  ): TopSortResult<T> {
    const modifiedNodeIdsReversed = modifiedNodeIds.reverse()
    modifiedNodeIdsReversed.forEach((id: number) => this.runDFS(id))
    const shouldBeUpdatedMapping: boolean[] = []
    modifiedNodeIdsReversed.forEach((t: number) => {
      shouldBeUpdatedMapping[t] = true
    })
    const sorted: T[] = []
    const cycled: T[] = []
    this.order.reverse()
    this.order.forEach((t: number) => {
      const adjacentNodes = this.getAdjacentNodeIds(t)
      if (this.isOnCycle(t, adjacentNodes)) {
        cycled.push(this.nodesSparseArray[t])
        onCycle(this.nodesSparseArray[t])
        adjacentNodes.forEach((s: number) => shouldBeUpdatedMapping[s] = true)
      } else {
        sorted.push(this.nodesSparseArray[t])
        if (shouldBeUpdatedMapping[t] && operatingFunction(this.nodesSparseArray[t])) {
          adjacentNodes.forEach((s: number) => shouldBeUpdatedMapping[s] = true)
        }
      }
    })
    return {sorted, cycled}
  }

  /**
   * Returns true if the node was reached by this pass and has not been finalized yet,
   * i.e., its value may still change later in the pass.
   */
  public isPending(id: number): boolean {
    return Boolean(this.inSCC[id]) && this.nodeStatus[id] !== NodeVisitStatus.FINALIZED
  }

  /**
   * Requests that a pending node is computed before the node being processed is retried. Can be called several times
   * for one evaluation, e.g., for every pending cell of a range. The operating function calls it right before it
   * returns {@link NodeProcessingResult.DEFERRED}.
   */
  public requestPull(id: number): void {
    this.pullRequests.push(id)
  }

  /**
   * Returns adjacent nodes of a given node.
   */
  private getAdjacentNodeIds(id: number): number[] {
    return this.edgesSparseArray[id].filter(adjacentId => adjacentId !== undefined && this.nodesSparseArray[adjacentId])
  }

  /**
   * Runs DFS starting from a given node.
   */
  private runDFS(v: number) {
    if (this.nodeStatus[v] !== undefined) {
      return
    }

    this.nodeStatus[v] = NodeVisitStatus.ON_STACK
    const DFSstack: number[] = [v]
    const SCCstack: number[] = []

    while (DFSstack.length > 0) {
      const u = DFSstack[DFSstack.length - 1]

      switch (this.nodeStatus[u]) {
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
      }
    }
  }

  /**
   * Handles a node that is on stack.
   */
  private handleOnStack(u: number, SCCstack: number[], DFSstack: number[]) {
    this.entranceTime[u] = this.timeCounter
    this.low[u] = this.timeCounter
    this.timeCounter++
    SCCstack.push(u)

    this.getAdjacentNodeIds(u).forEach((t: number) => {
      if (this.entranceTime[t] === undefined) {
        DFSstack.push(t)
        this.parent[t] = u
        this.nodeStatus[t] = NodeVisitStatus.ON_STACK
      }
    })

    this.nodeStatus[u] = NodeVisitStatus.PROCESSED
  }

  /**
   * Handles a node that is already processed.
   */
  private handleProcessed(u: number, SCCstack: number[], DFSstack: number[]) {
    let uLow = this.entranceTime[u]

    this.getAdjacentNodeIds(u).forEach((t: number) => {
      if (this.inSCC[t]) {
        return
      }

      uLow = this.parent[t] === u ? Math.min(uLow, this.low[t]) : Math.min(uLow, this.entranceTime[t])
    })

    this.low[u] = uLow

    if (uLow === this.entranceTime[u]) {
      const currentSCC: number[] = []

      do {
        currentSCC.push(SCCstack[SCCstack.length - 1])
        SCCstack.pop()
      } while (currentSCC[currentSCC.length - 1] !== u)

      currentSCC.forEach((t) => {
        this.inSCC[t] = true
      })

      this.order.push(...currentSCC)

      if (currentSCC.length > 1) {
        currentSCC.forEach((t) => {
          this.sccNonSingletons[t] = true
        })
      }
    }

    DFSstack.pop()
    this.nodeStatus[u] = NodeVisitStatus.POPPED
  }

  /**
   * Postprocesses the result of Tarjan's algorithm: processes the nodes in topological order.
   *
   * A node whose operating function returns DEFERRED has read a pending node P. P is pulled: its pending precedents
   * and then P itself are processed right away, from an explicit stack, and the node is retried. The main walk skips
   * nodes that were already processed this way. Cycles among the pulled nodes are found as in Tarjan's algorithm, see
   * {@link pullFor}.
   */
  private postprocess(modifiedNodeIds: number[], onCycle: (node: T) => void, operatingFunction: (node: T) => NodeProcessingResult): TopSortResult<T> {
    modifiedNodeIds.forEach((t: number) => {
      this.shouldBeUpdatedMapping[t] = true
    })

    this.order.reverse()

    for (const t of this.order) {
      if (this.nodeStatus[t] === NodeVisitStatus.FINALIZED || this.nodesSparseArray[t] === undefined) {
        continue
      }
      if (this.pullRequests.length > 0) {
        this.pullRequests = []
      }
      if (this.processNode(t, onCycle, operatingFunction) === NodeProcessingResult.DEFERRED) {
        this.pullFor(t, onCycle, operatingFunction)
      }
    }

    return {sorted: this.sorted, cycled: this.cycled}
  }

  /**
   * Called after the root node was deferred: computes the pending nodes it requested and retries it until it is
   * finalized.
   *
   * The pulled nodes are walked depth first, like in Tarjan's algorithm: a node is computed once every pending node it
   * reads is finalized. A node that reads a node still on the walk's stack is on a cycle with it; the nodes of a cycle
   * stay pending until every node the cycle reads is computed, and then all get the cycle treatment together, so a
   * node read by the cycle that also reads one of its nodes is found to be on it.
   */
  private pullFor(root: number, onCycle: (node: T) => void, operatingFunction: (node: T) => NodeProcessingResult): void {
    const path: number[] = []
    const sccStack: number[] = []
    const enter = (id: number) => {
      this.pullIndex[id] = this.pullCounter
      this.pullLow[id] = this.pullCounter
      this.pullCounter++
      path.push(id)
      sccStack.push(id)
      this.onPullStack[id] = true
    }

    enter(root)
    this.recordRequests(root)

    while (path.length > 0) {
      const t = path[path.length - 1]

      const next = this.takeNextUnvisited(t, this.requested.get(t)) ?? (t !== root ? this.takeNextUnvisited(t, this.pendingPrecedentsOf(t)) : undefined)
      if (next !== undefined) {
        enter(next)
        continue
      }

      if (this.pullLow[t] < this.pullIndex[t]) {
        // on a cycle with a node lower on the path: it gets the cycle treatment when that node's cycle is complete
        path.pop()
        const parent = path[path.length - 1]
        this.pullLow[parent] = Math.min(this.pullLow[parent], this.pullLow[t])
        continue
      }

      if (sccStack[sccStack.length - 1] !== t || this.readsItself[t]) {
        // t and every node above it on the cycle stack form a cycle
        let member: number
        do {
          member = sccStack.pop() as number
          this.onPullStack[member] = false
          this.requested.delete(member)
          this.finalizeOnCycle(member, onCycle)
        } while (member !== t)
        path.pop()
        continue
      }

      if (this.pullRequests.length > 0) {
        this.pullRequests = []
      }
      if (this.processNode(t, onCycle, operatingFunction) === NodeProcessingResult.DEFERRED) {
        this.recordRequests(t)
        continue
      }
      sccStack.pop()
      this.onPullStack[t] = false
      this.requested.delete(t)
      path.pop()
    }
  }

  /**
   * Stores the nodes a just-deferred node requested, to be computed one by one before it is retried.
   */
  private recordRequests(t: number): void {
    const pending = [...new Set(this.pullRequests)].filter(id => this.isPending(id))
    if (pending.length === 0) {
      throw new Error('A node was deferred without requesting a pending node.')
    }
    this.requested.set(t, pending.reverse())
  }

  /**
   * Returns the pending precedents of a pulled node, collected once per node and consumed as they get finalized.
   */
  private pendingPrecedentsOf(t: number): number[] {
    let pending = this.pendingPrecedents.get(t)
    if (pending === undefined) {
      pending = this.precedentIds(t).filter(id => this.isPending(id))
      this.pendingPrecedents.set(t, pending)
    }
    return pending
  }

  /**
   * Takes from the end of the list the next pending node the walk has not entered yet, removing the nodes before it.
   * A removed node that is still on the cycle stack puts the given node on a cycle with it: it lowers the node's
   * `pullLow`, and sets `readsItself` if it is the node itself.
   */
  private takeNextUnvisited(t: number, list: number[] | undefined): number | undefined {
    while (list !== undefined && list.length > 0) {
      const id = list[list.length - 1]
      if (!this.isPending(id) || this.nodesSparseArray[id] === undefined) {
        list.pop()
      } else if (this.onPullStack[id]) {
        if (id === t) {
          this.readsItself[t] = true
        }
        this.pullLow[t] = Math.min(this.pullLow[t], this.pullIndex[id])
        list.pop()
      } else {
        return id
      }
    }
    return undefined
  }

  /**
   * Gives a node on a cycle the cycle treatment: finalizes it and marks the nodes that read it for update.
   */
  private finalizeOnCycle(t: number, onCycle: (node: T) => void): void {
    const node = this.nodesSparseArray[t]
    this.cycled.push(node)
    onCycle(node)
    this.getAdjacentNodeIds(t).forEach((s: number) => this.shouldBeUpdatedMapping[s] = true)
    this.nodeStatus[t] = NodeVisitStatus.FINALIZED
  }

  /**
   * Returns true if the node is on a cycle: in a strongly connected component of more than one node, or reading itself.
   */
  private isOnCycle(t: number, adjacentNodes: number[]): boolean {
    // The following line is a potential performance bottleneck.
    // Array.includes() is O(n) operation, which makes the whole algorithm O(n^2).
    // Idea for improvement: use Set<T>[] instead of number[][] for edgesSparseArray.
    return this.sccNonSingletons[t] || adjacentNodes.includes(t)
  }

  /**
   * Processes a single node: gives it the cycle treatment, skips it if it is current, or runs the operating function.
   * Finalizes the node unless the operating function returns DEFERRED.
   */
  private processNode(t: number, onCycle: (node: T) => void, operatingFunction: (node: T) => NodeProcessingResult): NodeProcessingResult {
    const node = this.nodesSparseArray[t]
    const adjacentNodes = this.getAdjacentNodeIds(t)

    if (this.isOnCycle(t, adjacentNodes)) {
      this.finalizeOnCycle(t, onCycle)
      return NodeProcessingResult.CHANGED
    }

    if (!this.shouldBeUpdatedMapping[t]) {
      this.sorted.push(node)
      this.nodeStatus[t] = NodeVisitStatus.FINALIZED
      return NodeProcessingResult.UNCHANGED
    }

    const result = operatingFunction(node)

    if (result === NodeProcessingResult.DEFERRED) {
      return result
    }

    this.sorted.push(node)
    this.nodeStatus[t] = NodeVisitStatus.FINALIZED
    if (result === NodeProcessingResult.CHANGED) {
      adjacentNodes.forEach((s: number) => this.shouldBeUpdatedMapping[s] = true)
    }
    return result
  }
}
