// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Conversion between gRPC proto messages and SDK typed objects.
 */

import type { ActionResult, ExecuteContext } from "./types.js";

/** Parse a JSON-encoded string into an object. Empty string → empty object. */
function parseJsonField(value: string): Record<string, unknown> {
  if (!value) return {};
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Build an ExecuteContext from raw proto ExecuteRequest fields. */
export function parseExecuteRequest(
  instanceId: string,
  nodeId: string,
  pluginRef: string,
  configJson: string,
  inputJson: string,
  parametersJson: string,
  capabilitiesJson: string,
  attempt: number,
): ExecuteContext {
  return {
    instanceId,
    nodeId,
    pluginRef,
    attempt,
    config: parseJsonField(configJson),
    input: parseJsonField(inputJson),
    parameters: parseJsonField(parametersJson),
    capabilities: parseJsonField(capabilitiesJson),
  };
}

/**
 * Convert an action handler's return value into (dataJson, error) strings.
 *
 * Accepts: Record (success), ActionResult (explicit), void/undefined (empty).
 */
export function serializeResult(
  result: Record<string, unknown> | ActionResult | void | undefined,
): { dataJson: string; error: string } {
  if (result == null) {
    return { dataJson: "", error: "" };
  }

  // Detect ActionResult shape: must have ONLY known ActionResult keys.
  // This prevents plain dicts like { error: "value", other: "data" } from
  // being misinterpreted as an error response.
  const keys = Object.keys(result);
  const isActionResult =
    keys.length > 0 &&
    keys.every((k) => k === "data" || k === "error");

  if (isActionResult) {
    const ar = result as ActionResult;
    if (typeof ar.error === "string" && ar.error) {
      return {
        dataJson: ar.data ? JSON.stringify(ar.data) : "",
        error: ar.error,
      };
    }
    if (ar.data && typeof ar.data === "object") {
      return {
        dataJson: JSON.stringify(ar.data),
        error: "",
      };
    }
  }

  // Plain dict
  return { dataJson: JSON.stringify(result), error: "" };
}

/**
 * Get a resolved credential value from the context.
 *
 * The engine injects credential data into either config or parameters
 * depending on where credential_id was declared. This checks both.
 *
 * @example
 * ```ts
 * const apiKey = getCredential(ctx, "api_key");
 * const baseUrl = getCredential(ctx, "base_url", "https://api.openai.com/v1");
 * ```
 */
export function getCredential(
  ctx: ExecuteContext,
  key: string,
  defaultValue: string = "",
): string {
  const fromConfig = ctx.config[key];
  if (typeof fromConfig === "string") return fromConfig;

  const fromParams = ctx.parameters[key];
  if (typeof fromParams === "string") return fromParams;

  return defaultValue;
}
