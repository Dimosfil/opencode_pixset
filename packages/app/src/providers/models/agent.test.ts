import { expect, test } from "bun:test"
import { agentModelPickerProvider, hasCustomAgent, resolveAgent } from "./agent"

test("hasCustomAgent detects only explicitly custom agents", () => {
  expect(hasCustomAgent([{ native: true }, { native: false }])).toBe(true)
  expect(hasCustomAgent([{ native: true }, {}])).toBe(false)
})

test("Pixet and PixsetCodex each limit the model picker to their provider", () => {
  expect(agentModelPickerProvider("Pixet")).toBe("ai-media-auto")
  expect(agentModelPickerProvider("PixsetCodex")).toBe("bothost-codex-pilot")
  expect(agentModelPickerProvider("build")).toBeUndefined()
  expect(agentModelPickerProvider(undefined)).toBeUndefined()
})

const agents = [{ name: "plan" }, { name: "build" }, { name: "custom" }]

const rows: { name: string; agents: { name: string }[]; requested?: string; expected: string }[] = [
  { name: "the requested available agent", agents, requested: "custom", expected: "custom" },
  { name: "build without a request", agents, requested: undefined, expected: "build" },
  { name: "build for a missing agent", agents, requested: "missing", expected: "build" },
  {
    name: "the first agent when build is unavailable",
    agents: [{ name: "custom" }],
    requested: "missing",
    expected: "custom",
  },
]

test.each(rows)("resolveAgent uses $name", (row) => {
  expect(resolveAgent(row.agents, row.requested)?.name).toBe(row.expected)
})
