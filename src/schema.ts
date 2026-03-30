// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Build gRPC NodeSchema from action definitions.
 *
 * JSON serialization uses sorted keys and compact separators to ensure
 * deterministic output matching the Python SDK for cross-SDK parity testing.
 */

import type { ActionDef, FieldDef, PluginMeta } from "./types.js";

/** Serialized NodeSchema matching the proto wire format. */
export interface NodeSchemaWire {
  plugin_ref: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  node_kind: string;
  docs: string;
  image_url: string;
  inputs_json: string;
  outputs_json: string;
  parameters_json: string;
  capability_ports_json: string;
  settings_json: string;
  provides_capability: string;
}

/** Serialize a FieldDef to the JSON format expected by Orbflow's FieldSchema. */
function fieldToDict(f: FieldDef): Record<string, unknown> {
  const result: Record<string, unknown> = {
    key: f.key,
    label: f.label ?? f.key,
    type: f.type ?? "string",
  };
  if (f.required) result.required = true;
  if (f.description != null) result.description = f.description;
  if (f.default != null) result.default = f.default;
  if (f.enum != null) result.enum = f.enum;
  if (f.credential_type != null) result.credential_type = f.credential_type;
  return result;
}

/**
 * Serialize fields to a JSON string with sorted keys and compact separators.
 * Returns empty string for empty arrays (matching proto convention).
 */
function fieldsToJson(fields?: FieldDef[]): string {
  if (!fields || fields.length === 0) return "";
  const dicts = fields.map(fieldToDict);
  // Sort keys within each dict for deterministic output.
  const sorted = dicts.map((d) => {
    const keys = Object.keys(d).sort();
    const obj: Record<string, unknown> = {};
    for (const k of keys) obj[k] = d[k];
    return obj;
  });
  return JSON.stringify(sorted);
}

/** Build a NodeSchema wire object from an action definition. */
export function buildNodeSchema(
  action: ActionDef,
  plugin: PluginMeta,
): NodeSchemaWire {
  let capPortsJson = "";
  if (action.capabilityPorts && action.capabilityPorts.length > 0) {
    const sorted = action.capabilityPorts.map((cp) => {
      const obj: Record<string, unknown> = {
        capability_type: cp.capability_type,
        key: cp.key,
      };
      if (cp.required) obj.required = true;
      if (cp.description != null) obj.description = cp.description;
      return obj;
    });
    capPortsJson = JSON.stringify(sorted);
  }

  return {
    plugin_ref: action.ref,
    name: action.name,
    description: action.description ?? "",
    category: plugin.category ?? "",
    icon: action.icon ?? plugin.icon ?? "",
    color: action.color ?? "",
    node_kind: action.nodeKind ?? "action",
    docs: action.docs ?? "",
    image_url: action.imageUrl ?? "",
    inputs_json: fieldsToJson(action.inputs),
    outputs_json: fieldsToJson(action.outputs),
    parameters_json: fieldsToJson(action.parameters),
    capability_ports_json: capPortsJson,
    settings_json: fieldsToJson(action.settings),
    provides_capability: action.providesCapability ?? "",
  };
}

/** Build schemas for all actions in a plugin. */
export function buildAllSchemas(
  plugin: PluginMeta,
  actions: ActionDef[],
): NodeSchemaWire[] {
  return actions.map((a) => buildNodeSchema(a, plugin));
}
