// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Fluent API for defining Orbflow plugins.
 *
 * @example
 * ```ts
 * import { orbflow, Field } from "@orbflow/sdk";
 *
 * const plugin = orbflow("my-plugin", "1.0.0")
 *   .author("You")
 *   .category("utility")
 *   .icon("zap")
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
 */

import { type FieldInput, resolveFields } from "./fields.js";
import type {
  ActionDef,
  ExecuteContext,
  FieldDef,
  PluginDefinition,
  PluginMeta,
} from "./types.js";

// Re-export the original functions for backward compatibility.
export { createPlugin, defineAction, defineTrigger };

// ---------------------------------------------------------------------------
// Original functional API (kept for backward compat)
// ---------------------------------------------------------------------------

interface CreatePluginOptions extends PluginMeta {
  actions: ActionDef[];
}

function createPlugin(options: CreatePluginOptions): PluginDefinition {
  const { actions, ...meta } = options;
  if (!meta.name) throw new Error("Plugin name is required");
  if (!meta.version) throw new Error("Plugin version is required");
  if (actions.length === 0)
    throw new Error("Plugin must have at least one action");
  return { meta, actions };
}

function defineAction(def: ActionDef): ActionDef {
  if (!def.ref) throw new Error("Action ref is required");
  if (!def.name) throw new Error("Action name is required");
  if (!def.execute) throw new Error("Action execute handler is required");
  return { nodeKind: "action", ...def };
}

function defineTrigger(def: Omit<ActionDef, "nodeKind">): ActionDef {
  return defineAction({ ...def, nodeKind: "trigger" });
}

// ---------------------------------------------------------------------------
// Fluent builder API (new — the recommended way)
// ---------------------------------------------------------------------------

/** Handler function type with typed input/config/parameters. */
type ActionHandler = (ctx: ExecuteContext) => Promise<Record<string, unknown> | void>;

/** Shorthand action options for the fluent builder. */
interface ActionOptions {
  /** Display name. Defaults to capitalized action key. */
  name?: string;
  description?: string;
  inputs?: FieldInput[];
  outputs?: FieldInput[];
  parameters?: FieldInput[];
  icon?: string;
  color?: string;
  /** The handler function. */
  run: ActionHandler;
}

/** Shorthand trigger options. */
interface TriggerOptions extends ActionOptions {}

/** Slugify a name: "My Plugin" → "my-plugin". */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Capitalize: "greet-user" → "Greet User". */
function capitalize(s: string): string {
  return s
    .split(/[-_]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Fluent plugin builder. */
class PluginBuilder {
  private readonly meta: PluginMeta;
  private readonly actions: ActionDef[] = [];

  constructor(name: string, version: string) {
    this.meta = { name, version };
  }

  /** Set the plugin author. */
  author(author: string): this {
    this.meta.author = author;
    return this;
  }

  /** Set the marketplace category. */
  category(category: string): this {
    this.meta.category = category;
    return this;
  }

  /** Set the plugin icon (lucide icon name). */
  icon(icon: string): this {
    this.meta.icon = icon;
    return this;
  }

  /** Set the plugin description. */
  description(desc: string): this {
    this.meta.description = desc;
    return this;
  }

  /**
   * Add an action node.
   *
   * The `ref` is auto-generated as `plugin:<key>` from the action key.
   * The display `name` defaults to the capitalized key.
   *
   * @param key - Action identifier (e.g., "greet", "send-email")
   * @param options - Action definition with inputs, outputs, and handler
   */
  action(key: string, options: ActionOptions): this {
    this.actions.push({
      ref: `plugin:${slugify(key)}`,
      name: options.name ?? capitalize(key),
      description: options.description,
      nodeKind: "action",
      inputs: resolveFields(options.inputs),
      outputs: resolveFields(options.outputs),
      parameters: resolveFields(options.parameters),
      icon: options.icon,
      color: options.color,
      execute: options.run,
    });
    return this;
  }

  /**
   * Add a trigger node.
   *
   * Same as `action()` but sets `nodeKind` to `"trigger"`.
   */
  trigger(key: string, options: TriggerOptions): this {
    this.actions.push({
      ref: `plugin:${slugify(key)}`,
      name: options.name ?? capitalize(key),
      description: options.description,
      nodeKind: "trigger",
      inputs: resolveFields(options.inputs),
      outputs: resolveFields(options.outputs),
      parameters: resolveFields(options.parameters),
      icon: options.icon,
      color: options.color,
      execute: options.run,
    });
    return this;
  }

  /** Finalize and return the plugin definition. */
  build(): PluginDefinition {
    if (this.actions.length === 0) {
      throw new Error(
        `Plugin '${this.meta.name}' has no actions — add at least one with .action()`,
      );
    }
    return { meta: { ...this.meta }, actions: [...this.actions] };
  }
}

/**
 * Create a plugin with the fluent builder API.
 *
 * @example
 * ```ts
 * const plugin = orbflow("my-plugin", "1.0.0")
 *   .author("You")
 *   .category("utility")
 *   .action("greet", {
 *     inputs: [Field.string("name").required()],
 *     outputs: [Field.string("greeting")],
 *     run: async ({ input }) => ({ greeting: `Hello, ${input.name}!` }),
 *   })
 *   .build();
 * ```
 */
export function orbflow(name: string, version: string): PluginBuilder {
  return new PluginBuilder(name, version);
}
