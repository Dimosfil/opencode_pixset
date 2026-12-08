import { expect, test } from "bun:test"
import { createRoot } from "solid-js"
import { createStore } from "solid-js/store"
import { createComposerEditor } from "../src/composer/editor/interaction"
import type { ComposerPersistedState } from "../src/composer/types"

test.each([
  { key: "Escape", shiftKey: false, isComposing: false, dismissed: true },
  { key: "Tab", shiftKey: true, isComposing: false, dismissed: false },
  { key: "Tab", shiftKey: false, isComposing: true, dismissed: false },
])("prediction keyboard handling: $key, shift=$shiftKey, IME=$isComposing", (row) => {
  const text = "Покажи изменённые файлы."

  const value = createRoot((dispose) => {
    const store = createStore<ComposerPersistedState>({ prompt: [], context: { items: [] } })
    const [calls, setCalls] = createStore({ dismissed: false, submitted: false })

    const editor = createComposerEditor({
      store,
      commands: () => [],
      context: () => [],
      searchContextFiles: () => [],
      view: {
        prediction: {
          text: () => (calls.dismissed ? undefined : text),
          dismiss: () => setCalls("dismissed", true),
        },
        submit: {
          stopping: () => false,
          onSubmit: () => setCalls("submitted", true),
          onStop() {},
        },
      },
    })

    return { editor, calls, dispose }
  })

  try {
    expect(value.editor.value()).toBe("")

    const event = new KeyboardEvent("keydown", {
      key: row.key,
      shiftKey: row.shiftKey,
      isComposing: row.isComposing,
      cancelable: true,
    })

    value.editor.onKeyDown(event)
    expect(event.defaultPrevented).toBe(row.dismissed)
    expect(value.editor.value()).toBe("")
    expect(value.calls.dismissed).toBe(row.dismissed)
    expect(value.calls.submitted).toBe(false)
  } finally {
    value.dispose()
  }
})

test.each([
  { key: "Tab", isComposing: true, keyCode: 9, selections: 0, prevented: false },
  { key: "Tab", isComposing: false, keyCode: 229, selections: 0, prevented: false },
  { key: "Enter", isComposing: false, keyCode: 229, selections: 0, prevented: false },
  { key: "Tab", isComposing: false, keyCode: 9, selections: 1, prevented: true },
])("IME key ownership: $key, composing=$isComposing, keyCode=$keyCode", (row) => {
  const value = createRoot((dispose) => {
    const store = createStore<ComposerPersistedState>({ prompt: [], context: { items: [] } })

    const [calls, setCalls] = createStore({ selections: 0 })

    const editor = createComposerEditor({
      store,
      commands: () => [{ id: "review", kind: "command", label: "/review" }],
      context: () => [],
      searchContextFiles: () => [],
      onSuggestionSelect: () => () => setCalls("selections", (count) => count + 1),
      view: {
        submit: {
          stopping: () => false,
          onSubmit() {},
          onStop() {},
        },
      },
    })

    return { editor, calls, dispose }
  })

  try {
    value.editor.openCommands()
    value.editor.dispatch({ type: "popover.results", ids: ["review"] })
    expect(value.editor.state.popover.type).toBe("command-inline")
    expect(value.editor.suggestions().map((item) => item.id)).toEqual(["review"])

    const event = new KeyboardEvent("keydown", {
      key: row.key,
      isComposing: row.isComposing,
      cancelable: true,
    })

    // happy-dom does not initialize the legacy keyCode field from KeyboardEventInit.
    Object.defineProperty(event, "keyCode", { value: row.keyCode })
    expect(value.editor.onKeyDown(event)).toBe(true)
    expect(value.calls.selections).toBe(row.selections)
    expect(event.defaultPrevented).toBe(row.prevented)

    if (!row.selections) expect(value.editor.state.popover.type).toBe("command-inline")
  } finally {
    value.dispose()
  }
})
