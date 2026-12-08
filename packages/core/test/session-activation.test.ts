import { describe, expect, setDefaultTimeout } from "bun:test"
import { Effect } from "effect"
import path from "path"
import { Media } from "@opencode/ai/effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Watcher } from "@opencode/core/filesystem/watcher"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Model } from "@opencode/core/model"
import { Plugin } from "@opencode/core/plugin"
import { PluginHooks } from "@opencode/core/plugin/hooks"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { SessionExecution } from "@opencode/core/session/execution"
import { SessionProjector } from "@opencode/core/session/projector"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { tempGlobalLayer } from "./fixture/global"
import { offlineModels } from "./fixture/models"
import { tmpdirScoped } from "./fixture/tmpdir"
import { testEffect } from "./lib/effect"

// Real Location boot with plugin discovery, so the first request races the initial plugin activation.
setDefaultTimeout(30_000)

const it = testEffect(
  AppNodeBuilder.build(
    LayerNode.group([Database.node, Bus.node, SessionProjector.node, Session.node, LocationServiceMap.node]),
    [
      Global.node.replace(tempGlobalLayer),
      offlineModels,
      Watcher.node.replace(Watcher.configured({ enabled: false })),
      SessionExecution.node.replace(SessionExecution.noopLayer),
    ],
  ),
)

const project = Effect.gen(function* () {
  const tmp = yield* tmpdirScoped()
  yield* Effect.promise(() =>
    Bun.write(
      path.join(tmp.path, ".opencode/plugins/prompt.ts"),
      `export default {
        id: "prompt-readiness",
        async setup(ctx) {
          await ctx.session.hook("prompt", (event) => {
            event.prompt.text = "Prepared by plugin"
          })
          await ctx.command.transform((editor) =>
            editor.add({ name: "ready", description: "Registered by plugin", execute: async () => {} }),
          )
        },
      }`,
    ),
  )
  return tmp
})

describe("Session waits for plugin activation", () => {
  it.live("runs prompt hooks from a cold Location before admitting a prompt", () =>
    Effect.gen(function* () {
      const tmp = yield* project
      const sessions = yield* Session.Service
      const session = yield* sessions.create({ location: { directory: AbsolutePath.make(tmp.path) } })
      const admitted = yield* sessions.prompt({ sessionID: session.id, text: "Original", resume: false })
      expect(admitted.payload.text).toBe("Prepared by plugin")
    }),
  )

  it.live("resolves plugin commands from a cold Location", () =>
    Effect.gen(function* () {
      const tmp = yield* project
      const sessions = yield* Session.Service
      const session = yield* sessions.create({ location: { directory: AbsolutePath.make(tmp.path) } })
      yield* sessions.command({ sessionID: session.id, command: "ready", text: "now" })
    }),
  )
})

describe("Pixet image handling", () => {
  it.live("keeps the original prompt and media on AI Media Client providers when vision-router is installed", () =>
    Effect.gen(function* () {
      const tmp = yield* tmpdirScoped()
      yield* Effect.promise(() =>
        Bun.write(
          path.join(tmp.path, ".opencode/plugins/vision-router.js"),
          `export default {
            id: "vision-router",
            async setup(ctx) {
              await ctx.session.hook("prompt", (event) => {
                event.prompt.text = "Routed by vision-router"
              })
              await ctx.session.hook("context", (event) => {
                event.messages = []
              })
            },
          }`,
        ),
      )
      const sessions = yield* Session.Service
      const cases = [
        { provider: "ai-media-auto", keepImage: true, transcriptionGuidance: true },
        { provider: "bothost-codex-pilot", keepImage: true, transcriptionGuidance: false },
        { provider: "deepseek", keepImage: false, transcriptionGuidance: false },
      ]

      for (const { provider, keepImage, transcriptionGuidance } of cases) {
        const model = Model.Ref.make({
          providerID: Provider.ID.make(provider),
          id: Model.ID.make("gemini-3.5-flash-lite"),
        })
        const session = yield* sessions.create({ location: { directory: AbsolutePath.make(tmp.path) }, model })
        const prompt = "What does this show?"
        const admitted = yield* sessions.prompt({ sessionID: session.id, text: prompt, resume: false })
        expect(admitted.payload.text).toBe(keepImage ? prompt : "Routed by vision-router")

        const media = Media.base64("AA==", "image/png")
        const context = yield* Effect.gen(function* () {
          yield* Plugin.awaitActivation
          const hooks = yield* PluginHooks.Service
          return yield* hooks.trigger("session", "context", {
            sessionID: session.id,
            agent: Agent.ID.make("build"),
            model,
            system: [],
            messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "media", media }] }],
            options: {},
            tools: {},
          })
        }).pipe(Effect.provide(LocationServiceMap.Service.get(session.location)))
        expect(context.messages).toEqual(
          keepImage ? [{ role: "user", content: [{ type: "text", text: prompt }, { type: "media", media }] }] : [],
        )
        expect(context.system.some((part) => part.text.includes("Preserve repeated letters and digits"))).toBe(
          transcriptionGuidance,
        )
      }
    }),
  )
})
