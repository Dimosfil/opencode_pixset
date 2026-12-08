import { createEffect, createSignal, on, onCleanup, type Accessor } from "solid-js"
import { idlePrediction, transitionPrediction, type PredictionObservation } from "./prediction-machine"

const prompt = [
  "Predict a helpful next message the user might type after the last assistant reply.",
  "Write from the user's perspective in their language. Return one short line of plain text, at most 160 characters.",
  "Only suggest a natural, concrete follow-up. If there is none, return an empty response. Do not call tools.",
].join(" ")

export function createComposerPrediction(input: {
  observe: Accessor<PredictionObservation>
  generate: (prompt: string, signal: AbortSignal) => Promise<string>
}) {
  const [state, setState] = createSignal(idlePrediction)

  createEffect(
    on(input.observe, (source) => setState((current) => transitionPrediction(current, { type: "observe", source }))),
  )

  createEffect(
    on(state, (current) => {
      if (current.type !== "loading") return

      const controller = new AbortController()
      onCleanup(() => controller.abort())
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)])

      const settle = (text?: string) => {
        if (controller.signal.aborted) return

        setState((next) => transitionPrediction(next, { type: "settle", reply: current.reply, text }))
      }

      void input.generate(prompt, signal).then(settle, () => settle())
    }),
  )

  return {
    text: () => {
      const current = state()

      if (current.type !== "ready") return

      const source = input.observe()

      if (source.eligible && !source.working && source.empty && source.completed && source.latest === current.reply)
        return current.text
    },
    dismiss: () => setState((current) => transitionPrediction(current, { type: "dismiss" })),
  }
}
