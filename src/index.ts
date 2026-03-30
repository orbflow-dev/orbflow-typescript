// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * @orbflow/sdk — Build workflow plugins in TypeScript.
 *
 * @example Fluent API (recommended)
 * ```ts
 * import { orbflow, Field, serve } from "@orbflow/sdk";
 *
 * const plugin = orbflow("my-plugin", "1.0.0")
 *   .author("You")
 *   .category("utility")
 *   .action("greet", {
 *     inputs:  [Field.string("name").required()],
 *     outputs: [Field.string("greeting")],
 *     run: async ({ input }) => ({
 *       greeting: `Hello, ${input.name}!`,
 *     }),
 *   })
 *   .build();
 *
 * serve(plugin);
 * ```
 *
 * @example Object API (alternative)
 * ```ts
 * import { createPlugin, defineAction, serve } from "@orbflow/sdk";
 *
 * const plugin = createPlugin({
 *   name: "my-plugin", version: "1.0.0",
 *   actions: [
 *     defineAction({
 *       ref: "plugin:greet", name: "Greet",
 *       inputs: [{ key: "name", type: "string", required: true }],
 *       outputs: [{ key: "greeting", type: "string" }],
 *       execute: async (ctx) => ({ greeting: `Hello, ${ctx.input.name}!` }),
 *     }),
 *   ],
 * });
 *
 * serve(plugin);
 * ```
 */

// Fluent API (recommended)
export { orbflow } from "./functional.js";
export { Field } from "./fields.js";

// Object API (backward compatible)
export { createPlugin, defineAction, defineTrigger } from "./functional.js";

// Server
export { serve } from "./server.js";

// Types
export type {
  ActionDef,
  ActionResult,
  ExecuteContext,
  FieldDef,
  FieldType,
  PluginDefinition,
  PluginMeta,
  ServeOptions,
} from "./types.js";

// Schema (for advanced use / manifest generation)
export { buildNodeSchema, buildAllSchemas } from "./schema.js";
export type { NodeSchemaWire } from "./schema.js";

// Convert (for advanced use / testing)
export { getCredential, parseExecuteRequest, serializeResult } from "./convert.js";
