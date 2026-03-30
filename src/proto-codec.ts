// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Minimal protobuf codec for the OrbflowPlugin gRPC service.
 *
 * Hand-rolled encoder/decoder matching proto/plugin.proto field numbers.
 * Avoids requiring buf/protoc codegen for plugin authors.
 */

import type { NodeSchemaWire } from "./schema.js";

// -- Varint helpers ----------------------------------------------------------

function encodeVarint(value: number): Uint8Array {
  const bytes: number[] = [];
  while (value > 0x7f) {
    bytes.push((value & 0x7f) | 0x80);
    value >>>= 7;
  }
  bytes.push(value & 0x7f);
  return new Uint8Array(bytes);
}

function decodeVarint(
  data: Uint8Array,
  offset: number,
): { value: number; offset: number } {
  let result = 0;
  let shift = 0;
  while (offset < data.length) {
    const byte = data[offset++];
    if (shift < 28) {
      result |= (byte & 0x7f) << shift;
    } else if (shift === 28) {
      // Only the low 4 bits matter for a 32-bit value.
      result |= (byte & 0x0f) << 28;
    }
    // For shifts > 28 (bytes 5-9 of a negative int32), skip the bits
    // but still consume the continuation bytes.
    if (!(byte & 0x80)) break;
    shift += 7;
    if (shift > 63) {
      throw new RangeError(`varint overflow at offset ${offset}`);
    }
  }
  return { value: result >>> 0, offset };
}

// -- Field encoders ----------------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeStringField(fieldNumber: number, value: string): Uint8Array {
  if (!value) return new Uint8Array(0);
  const encoded = encoder.encode(value);
  const tag = encodeVarint((fieldNumber << 3) | 2);
  const length = encodeVarint(encoded.length);
  const result = new Uint8Array(tag.length + length.length + encoded.length);
  result.set(tag, 0);
  result.set(length, tag.length);
  result.set(encoded, tag.length + length.length);
  return result;
}

function encodeBoolField(fieldNumber: number, value: boolean): Uint8Array {
  if (!value) return new Uint8Array(0);
  const tag = encodeVarint((fieldNumber << 3) | 0);
  const result = new Uint8Array(tag.length + 1);
  result.set(tag, 0);
  result[tag.length] = 1;
  return result;
}

function encodeBytesField(
  fieldNumber: number,
  value: Uint8Array,
): Uint8Array {
  if (value.length === 0) return new Uint8Array(0);
  const tag = encodeVarint((fieldNumber << 3) | 2);
  const length = encodeVarint(value.length);
  const result = new Uint8Array(tag.length + length.length + value.length);
  result.set(tag, 0);
  result.set(length, tag.length);
  result.set(value, tag.length + length.length);
  return result;
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    result.set(a, offset);
    offset += a.length;
  }
  return result;
}

// -- Decoders ----------------------------------------------------------------

export interface ExecuteRequestFields {
  instance_id: string;
  node_id: string;
  plugin_ref: string;
  config_json: string;
  input_json: string;
  parameters_json: string;
  capabilities_json: string;
  attempt: number;
}

export function decodeExecuteRequest(data: Uint8Array): ExecuteRequestFields {
  const result: ExecuteRequestFields = {
    instance_id: "",
    node_id: "",
    plugin_ref: "",
    config_json: "",
    input_json: "",
    parameters_json: "",
    capabilities_json: "",
    attempt: 0,
  };

  const stringFields: Record<number, string> = {
    1: "instance_id",
    2: "node_id",
    3: "plugin_ref",
    4: "config_json",
    5: "input_json",
    6: "parameters_json",
    7: "capabilities_json",
  };

  let offset = 0;
  while (offset < data.length) {
    const tag = decodeVarint(data, offset);
    offset = tag.offset;
    const fieldNumber = tag.value >> 3;
    const wireType = tag.value & 0x07;

    if (wireType === 2) {
      const len = decodeVarint(data, offset);
      offset = len.offset;
      if (offset + len.value > data.length) {
        break; // Truncated message — stop parsing.
      }
      const value = decoder.decode(data.subarray(offset, offset + len.value));
      offset += len.value;
      const field = stringFields[fieldNumber];
      if (field && field in result) {
        (result as unknown as Record<string, string | number>)[field] = value;
      }
    } else if (wireType === 0) {
      const val = decodeVarint(data, offset);
      offset = val.offset;
      if (fieldNumber === 8) result.attempt = val.value;
    }
  }

  return result;
}

// -- Encoders ----------------------------------------------------------------

export function encodeExecuteResponse(dataJson: string, error: string): Uint8Array {
  return concat(
    encodeStringField(1, dataJson),
    encodeStringField(2, error),
  );
}

function encodeNodeSchema(schema: NodeSchemaWire): Uint8Array {
  return concat(
    encodeStringField(1, schema.plugin_ref),
    encodeStringField(2, schema.name),
    encodeStringField(3, schema.description),
    encodeStringField(4, schema.category),
    encodeStringField(5, schema.icon),
    encodeStringField(6, schema.color),
    encodeStringField(7, schema.node_kind),
    encodeStringField(8, schema.docs),
    encodeStringField(9, schema.image_url),
    encodeStringField(10, schema.inputs_json),
    encodeStringField(11, schema.outputs_json),
    encodeStringField(12, schema.parameters_json),
    encodeStringField(13, schema.capability_ports_json),
    encodeStringField(14, schema.settings_json),
    encodeStringField(15, schema.provides_capability),
  );
}

export function encodeGetSchemasResponse(schemas: NodeSchemaWire[]): Uint8Array {
  const parts = schemas.map((s) => encodeBytesField(1, encodeNodeSchema(s)));
  return concat(...parts);
}

export function encodeHealthCheckResponse(
  healthy: boolean,
  version: string,
): Uint8Array {
  return concat(encodeBoolField(1, healthy), encodeStringField(2, version));
}
