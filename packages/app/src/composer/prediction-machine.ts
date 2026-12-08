export type PredictionState =
  | { type: "idle" }
  | { type: "running"; before: string | undefined }
  | { type: "loading"; reply: string }
  | { type: "ready"; reply: string; text: string }

export type PredictionObservation = {
  eligible: boolean
  working: boolean
  empty: boolean
  latest: string | undefined
  completed: boolean
}

type PredictionEvent =
  | { type: "observe"; source: PredictionObservation }
  | { type: "settle"; reply: string; text?: string }
  | { type: "dismiss" }

export const idlePrediction: PredictionState = Object.freeze({ type: "idle" })

export function transitionPrediction(state: PredictionState, event: PredictionEvent): PredictionState {
  if (event.type === "dismiss") return idlePrediction

  if (event.type === "settle") {
    if (state.type !== "loading" || state.reply !== event.reply) return state

    const text = event.text?.trim()

    return text && text.length <= 240 && !/[\r\n]/.test(text)
      ? { type: "ready", reply: state.reply, text }
      : idlePrediction
  }

  const { eligible, working, empty, latest, completed } = event.source

  if (!eligible) return idlePrediction

  if (working) return state.type === "running" ? state : { type: "running", before: completed ? latest : undefined }

  if (!empty || !latest || !completed) return idlePrediction

  if (state.type === "running") return latest === state.before ? idlePrediction : { type: "loading", reply: latest }

  if ((state.type === "loading" || state.type === "ready") && state.reply === latest) return state

  return idlePrediction
}
