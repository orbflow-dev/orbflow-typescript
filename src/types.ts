// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Core types for Orbflow plugin development.
 */

/** Supported field types for plugin inputs/outputs/parameters. */
export type FieldType =
  | "string"
  | "number"
  | "boolean"
  | "object"
  | "array"
  | "select"
  | "code"
  | "json"
  | "textarea"
  | "password"
  | "credential";

/** Definition of a single input, output, or parameter field. */
export interface FieldDef {
  /** Machine-readable field identifier (snake_case). */
  key: string;
  /** Field data type. */
  type?: FieldType;
  /** Whether this field must be provided. */
  required?: boolean;
  /** Human-readable display label. Defaults to key. */
  label?: string;
  /** Help text shown in the UI. */
  description?: string;
  /** Default value for parameters. */
  default?: unknown;
  /** Dropdown options. */
  enum?: string[];
  /** For type="credential": which credential types to accept. */
  credential_type?: string;
}

/** Context passed to an action handler during execution. */
export interface ExecuteContext {
  /** Workflow execution instance ID. */
  instanceId: string;
  /** This node's ID in the workflow. */
  nodeId: string;
  /** The action's ref string (e.g., "plugin:weather-forecast"). */
  pluginRef: string;
  /** Retry attempt number (0-based). */
  attempt: number;
  /** Node configuration (includes resolved credentials). */
  config: Record<string, unknown>;
  /** Data from upstream nodes. */
  input: Record<string, unknown>;
  /** Static parameters set in the builder. */
  parameters: Record<string, unknown>;
  /** Capability node outputs (e.g., DB connections). */
  capabilities: Record<string, unknown>;
}

/** Explicit success/error return from an action handler. */
export interface ActionResult {
  data?: Record<string, unknown>;
  error?: string;
}

/** Metadata for the @plugin / createPlugin definition. */
export interface PluginMeta {
  name: string;
  version: string;
  author?: string;
  category?: string;
  icon?: string;
  description?: string;
}

/** A capability dependency or provision on a node. */
export interface CapabilityPort {
  key: string;
  capability_type: string;
  required?: boolean;
  description?: string;
}

/** Metadata for a single action/trigger node. */
export interface ActionDef {
  /** Unique node identifier (e.g., "plugin:weather-forecast"). */
  ref: string;
  /** Display name in builder. */
  name: string;
  /** Help text. */
  description?: string;
  /** "action", "trigger", or "capability". */
  nodeKind?: "action" | "trigger" | "capability";
  /** Input field definitions. */
  inputs?: FieldDef[];
  /** Output field definitions. */
  outputs?: FieldDef[];
  /** Parameter field definitions. */
  parameters?: FieldDef[];
  /** Advanced settings (separate from parameters in UI). */
  settings?: FieldDef[];
  /** Capability ports this node requires. */
  capabilityPorts?: CapabilityPort[];
  /** Capability type this node provides (e.g., "postgres"). */
  providesCapability?: string;
  /** Override plugin-level icon. */
  icon?: string;
  /** Override plugin-level color. */
  color?: string;
  /** Documentation URL. */
  docs?: string;
  /** Image URL for the node card. */
  imageUrl?: string;
  /** The handler function. */
  execute: (ctx: ExecuteContext) => Promise<Record<string, unknown> | ActionResult | void>;
}

/** A fully defined plugin with metadata and actions. */
export interface PluginDefinition {
  meta: PluginMeta;
  actions: ActionDef[];
}

/** Options for the gRPC server. */
export interface ServeOptions {
  /** Bind address. Default: "0.0.0.0". */
  host?: string;
  /** gRPC port. Default: 50051. */
  port?: number;
  /** Shutdown timeout in ms. Default: 5000. */
  shutdownTimeoutMs?: number;
}
