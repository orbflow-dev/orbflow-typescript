// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * gRPC server hosting a Orbflow plugin.
 *
 * Uses Node's native http2 module to implement the gRPC protocol directly,
 * avoiding a dependency on generated protobuf stubs. This means plugin
 * authors never need to run `buf generate` or `protoc`.
 *
 * The server implements three RPCs from plugin.proto:
 * - /orbflow.plugin.v1.OrbflowPlugin/Execute
 * - /orbflow.plugin.v1.OrbflowPlugin/GetSchemas
 * - /orbflow.plugin.v1.OrbflowPlugin/HealthCheck
 */

import * as http2 from "node:http2";
import { parseExecuteRequest, serializeResult } from "./convert.js";
import {
  decodeExecuteRequest,
  encodeExecuteResponse,
  encodeGetSchemasResponse,
  encodeHealthCheckResponse,
} from "./proto-codec.js";
import { buildAllSchemas, type NodeSchemaWire } from "./schema.js";
import type { ActionDef, PluginDefinition, ServeOptions } from "./types.js";

/**
 * Start a gRPC server hosting the plugin. Blocks until shutdown signal.
 */
export async function serve(
  plugin: PluginDefinition,
  options?: ServeOptions,
): Promise<void> {
  const host = options?.host ?? "0.0.0.0";
  const port = options?.port ?? 50051;

  const actionMap = new Map<string, ActionDef>();
  for (const action of plugin.actions) {
    actionMap.set(action.ref, action);
  }

  const schemas = buildAllSchemas(plugin.meta, plugin.actions);

  const server = http2.createServer();

  server.on("stream", (stream, headers) => {
    const path = headers[":path"] as string;
    const contentType = (headers["content-type"] as string) ?? "";

    // gRPC uses application/grpc content type.
    if (!contentType.startsWith("application/grpc")) {
      stream.respond({ ":status": 415 });
      stream.end();
      return;
    }

    const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    stream.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        aborted = true;
        stream.close(http2.constants.NGHTTP2_CANCEL);
        return;
      }
      chunks.push(chunk);
    });

    stream.on("end", () => {
      if (aborted) return;

      const body = Buffer.concat(chunks);

      // Validate gRPC frame: 1 byte compressed flag + 4 bytes length.
      if (body.length < 5) {
        // Empty request (e.g., GetSchemas, HealthCheck) — valid.
        const messageData = new Uint8Array(0);
        void handleAndRespond(stream, path, messageData, actionMap, schemas, plugin);
        return;
      }
      if (body[0] !== 0) {
        stream.respond({
          ":status": 200,
          "content-type": "application/grpc+proto",
          "grpc-status": "12", // UNIMPLEMENTED
          "grpc-message": "compressed gRPC frames not supported",
        });
        stream.end();
        return;
      }
      const msgLen = body.readUInt32BE(1);
      const messageData = body.subarray(5, 5 + Math.min(msgLen, body.length - 5));

      void handleAndRespond(stream, path, messageData, actionMap, schemas, plugin);
    });
  });

  return new Promise<void>((resolve) => {
    server.listen(port, host, () => {
      console.log(
        `[orbflow-sdk] Plugin '${plugin.meta.name}' v${plugin.meta.version} ` +
          `serving on ${host}:${port} (${plugin.actions.length} actions)`,
      );
    });

    // Graceful shutdown on SIGTERM / SIGINT.
    const onShutdown = () => {
      // Remove listeners to prevent accumulation on repeated serve() calls.
      process.off("SIGTERM", onShutdown);
      process.off("SIGINT", onShutdown);

      console.log(`[orbflow-sdk] Shutting down '${plugin.meta.name}'...`);
      const forceTimer = setTimeout(() => {
        console.log(`[orbflow-sdk] Forced shutdown after timeout.`);
        resolve();
      }, options?.shutdownTimeoutMs ?? 5000);

      server.close(() => {
        clearTimeout(forceTimer);
        console.log(`[orbflow-sdk] Plugin '${plugin.meta.name}' stopped.`);
        resolve();
      });
    };

    process.once("SIGTERM", onShutdown);
    process.once("SIGINT", onShutdown);
  });
}

/** Send gRPC response frame, with sanitized error handling. */
async function handleAndRespond(
  stream: http2.ServerHttp2Stream,
  path: string,
  messageData: Uint8Array,
  actionMap: Map<string, ActionDef>,
  schemas: NodeSchemaWire[],
  plugin: PluginDefinition,
): Promise<void> {
  try {
    const response = await handleRpc(path, messageData, actionMap, schemas, plugin);
    const frame = Buffer.alloc(5 + response.length);
    frame[0] = 0; // no compression
    frame.writeUInt32BE(response.length, 1);
    frame.set(response, 5);

    // gRPC spec: grpc-status must be in HTTP/2 trailers when data is present.
    // Use waitForTrailers to send them after the DATA frame.
    stream.on("wantTrailers", () => {
      stream.sendTrailers({
        "grpc-status": "0",
        "grpc-message": "",
      });
    });

    stream.respond(
      {
        ":status": 200,
        "content-type": "application/grpc+proto",
      },
      { waitForTrailers: true },
    );
    stream.end(frame);
  } catch (err) {
    // Log full error server-side; return sanitized message to caller.
    // Error path uses Trailers-Only format (no data frame), so grpc-status
    // in initial headers is spec-compliant.
    console.error("[orbflow-sdk] RPC error:", err);
    stream.respond({
      ":status": 200,
      "content-type": "application/grpc+proto",
      "grpc-status": "13", // INTERNAL
      "grpc-message": "internal error",
    });
    stream.end();
  }
}

async function handleRpc(
  path: string,
  data: Uint8Array,
  actionMap: Map<string, ActionDef>,
  schemas: NodeSchemaWire[],
  plugin: PluginDefinition,
): Promise<Uint8Array> {
  switch (path) {
    case "/orbflow.plugin.v1.OrbflowPlugin/Execute":
      return handleExecute(data, actionMap);
    case "/orbflow.plugin.v1.OrbflowPlugin/GetSchemas":
      return encodeGetSchemasResponse(schemas);
    case "/orbflow.plugin.v1.OrbflowPlugin/HealthCheck":
      return encodeHealthCheckResponse(true, plugin.meta.version);
    default:
      return encodeExecuteResponse("", `unknown RPC: ${path}`);
  }
}

async function handleExecute(
  data: Uint8Array,
  actionMap: Map<string, ActionDef>,
): Promise<Uint8Array> {
  const req = decodeExecuteRequest(data);

  const action = actionMap.get(req.plugin_ref);
  if (!action) {
    return encodeExecuteResponse("", `unknown plugin_ref: ${req.plugin_ref}`);
  }

  const ctx = parseExecuteRequest(
    req.instance_id,
    req.node_id,
    req.plugin_ref,
    req.config_json,
    req.input_json,
    req.parameters_json,
    req.capabilities_json,
    req.attempt,
  );

  try {
    const result = await action.execute(ctx);
    const { dataJson, error } = serializeResult(result);
    return encodeExecuteResponse(dataJson, error);
  } catch (err) {
    console.error(`[orbflow-sdk] Action ${req.plugin_ref} failed:`, err);
    return encodeExecuteResponse("", String(err));
  }
}
