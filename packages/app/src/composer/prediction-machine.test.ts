import { expect, test } from "bun:test"
import {
  idlePrediction,
  transitionPrediction,
  type PredictionObservation,
  type PredictionState,
} from "./prediction-machine"

const finished = { eligible: true, working: false, empty: true, latest: "old", completed: true }

function observe(state: PredictionState, source: Partial<PredictionObservation> = {}) {
  return transitionPrediction(state, { type: "observe", source: { ...finished, ...source } })
}

test("requests one prediction for a new completed response and not for history on opening", () => {
  expect(observe(idlePrediction)).toBe(idlePrediction)
  const run = observe(idlePrediction, { working: true })
  expect(observe(run)).toBe(idlePrediction)

  const loading = observe(run, { latest: "new" })
  expect(loading).toEqual({ type: "loading", reply: "new" })
  const midReply = observe(idlePrediction, { latest: "new", completed: false, working: true })
  expect(observe(midReply, { latest: "new" })).toEqual(loading)
  expect(observe(loading, { latest: "new" })).toBe(loading)
  const ready = transitionPrediction(loading, { type: "settle", reply: "new", text: "  Check the logs.  " })
  expect(ready).toEqual({ type: "ready", reply: "new", text: "Check the logs." })
  const accepted = transitionPrediction(ready, { type: "dismiss" })
  expect(observe(accepted, { latest: "new" })).toBe(idlePrediction)
})

test("discards predictions when the draft or response changes and ignores late replies", () => {
  const run = observe(idlePrediction, { working: true, completed: false })
  const loading = observe(run, { latest: "new" })

  for (const change of [{ empty: false }, { eligible: false }, { latest: "different" }, { completed: false }]) {
    const state = observe(loading, { latest: "new", ...change })
    expect(state).toBe(idlePrediction)
    expect(transitionPrediction(state, { type: "settle", reply: "new", text: "Late suggestion" })).toBe(idlePrediction)
  }

  const anotherRun = observe(loading, { latest: "new", working: true, completed: false })
  const anotherRequest = observe(anotherRun, { latest: "newer" })
  expect(transitionPrediction(anotherRequest, { type: "settle", reply: "new", text: "Old suggestion" })).toBe(
    anotherRequest,
  )
  expect(transitionPrediction(anotherRequest, { type: "settle", reply: "newer", text: "Multiple\nlines" })).toBe(
    idlePrediction,
  )
})
