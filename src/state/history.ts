/**
 * Pure, framework-agnostic bounded Undo / Redo history stack.
 */

export interface HistoryState<T> {
  past: T[]
  present: T
  future: T[]
  limit: number
}

export interface PushHistoryOptions<T> {
  isEqual?: (a: T, b: T) => boolean
}

export function createHistory<T>(initial: T, limit = 40): HistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
    limit: Math.max(1, Math.floor(limit)),
  }
}

export function pushHistory<T>(
  state: HistoryState<T>,
  next: T,
  options?: PushHistoryOptions<T>
): HistoryState<T> {
  if (Object.is(state.present, next) || options?.isEqual?.(state.present, next)) {
    return state
  }

  const nextPast = [...state.past, state.present]
  const trimmedPast =
    nextPast.length > state.limit ? nextPast.slice(nextPast.length - state.limit) : nextPast

  return {
    past: trimmedPast,
    present: next,
    future: [],
    limit: state.limit,
  }
}

export function replaceHistoryPresent<T>(
  state: HistoryState<T>,
  next: T
): HistoryState<T> {
  if (Object.is(state.present, next)) return state
  return {
    ...state,
    present: next,
  }
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state
  const previous = state.past[state.past.length - 1]
  const nextPast = state.past.slice(0, -1)
  const nextFuture = [state.present, ...state.future].slice(0, state.limit)

  return {
    past: nextPast,
    present: previous,
    future: nextFuture,
    limit: state.limit,
  }
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state
  const [nextPresent, ...restFuture] = state.future
  const nextPast = [...state.past, state.present]
  const trimmedPast =
    nextPast.length > state.limit ? nextPast.slice(nextPast.length - state.limit) : nextPast

  return {
    past: trimmedPast,
    present: nextPresent,
    future: restFuture,
    limit: state.limit,
  }
}

export function canUndo<T>(state: HistoryState<T>): boolean {
  return state.past.length > 0
}

export function canRedo<T>(state: HistoryState<T>): boolean {
  return state.future.length > 0
}

export function clearHistory<T>(
  state: HistoryState<T>,
  nextPresent: T = state.present
): HistoryState<T> {
  return {
    past: [],
    present: nextPresent,
    future: [],
    limit: state.limit,
  }
}
