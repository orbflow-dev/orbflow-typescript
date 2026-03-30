import { describe, expect, it } from "vitest";
import {
  decodeExecuteRequest,
  encodeExecuteResponse,
  encodeGetSchemasResponse,
  encodeHealthCheckResponse,
} from "../src/proto-codec.js";
import type { NodeSchemaWire } from "../src/schema.js";

describe("decodeExecuteRequest", () => {
  it("decodes plugin_ref from protobuf bytes", () => {
    // Field 3, wire type 2, length 11, "plugin:test"
    const data = new Uint8Array([0x1a, 0x0b, ...new TextEncoder().encode("plugin:test")]);
    const result = decodeExecuteRequest(data);
    expect(result.plugin_ref).toBe("plugin:test");
    expect(result.instance_id).toBe("");
    expect(result.attempt).toBe(0);
  });

  it("decodes all fields", () => {
    const enc = new TextEncoder();
    const parts: Uint8Array[] = [];
    // Field 1: instance_id = "inst-1"
    parts.push(new Uint8Array([0x0a, 0x06, ...enc.encode("inst-1")]));
    // Field 2: node_id = "n1"
    parts.push(new Uint8Array([0x12, 0x02, ...enc.encode("n1")]));
    // Field 3: plugin_ref = "p:a"
    parts.push(new Uint8Array([0x1a, 0x03, ...enc.encode("p:a")]));
    // Field 4: config_json = "{}"
    parts.push(new Uint8Array([0x22, 0x02, ...enc.encode("{}")]));
    // Field 8: attempt = 3
    parts.push(new Uint8Array([0x40, 0x03]));

    const total = parts.reduce((s, p) => s + p.length, 0);
    const data = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      data.set(p, offset);
      offset += p.length;
    }

    const result = decodeExecuteRequest(data);
    expect(result.instance_id).toBe("inst-1");
    expect(result.node_id).toBe("n1");
    expect(result.plugin_ref).toBe("p:a");
    expect(result.config_json).toBe("{}");
    expect(result.attempt).toBe(3);
  });
});

describe("encodeExecuteResponse", () => {
  it("encodes success response", () => {
    const encoded = encodeExecuteResponse('{"ok":true}', "");
    expect(encoded.length).toBeGreaterThan(0);
    // Should contain the data string
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain('{"ok":true}');
  });

  it("encodes error response", () => {
    const encoded = encodeExecuteResponse("", "fail");
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain("fail");
  });

  it("encodes empty response", () => {
    const encoded = encodeExecuteResponse("", "");
    expect(encoded.length).toBe(0);
  });
});

describe("encodeGetSchemasResponse", () => {
  it("encodes single schema", () => {
    const schema: NodeSchemaWire = {
      plugin_ref: "plugin:test",
      name: "Test",
      description: "",
      category: "testing",
      icon: "",
      color: "",
      node_kind: "action",
      docs: "",
      image_url: "",
      inputs_json: '[{"key":"x","label":"x","type":"string"}]',
      outputs_json: "",
      parameters_json: "",
      capability_ports_json: "",
      settings_json: "",
      provides_capability: "",
    };
    const encoded = encodeGetSchemasResponse([schema]);
    expect(encoded.length).toBeGreaterThan(0);
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain("plugin:test");
  });

  it("encodes empty schemas", () => {
    const encoded = encodeGetSchemasResponse([]);
    expect(encoded.length).toBe(0);
  });
});

describe("encodeHealthCheckResponse", () => {
  it("encodes healthy response", () => {
    const encoded = encodeHealthCheckResponse(true, "1.0.0");
    expect(encoded.length).toBeGreaterThan(0);
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain("1.0.0");
  });

  it("encodes unhealthy (false) as empty bytes for bool field", () => {
    const encoded = encodeHealthCheckResponse(false, "1.0.0");
    // false is default for bool — not serialized. Only version string present.
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain("1.0.0");
    // No bool field byte (0x08 0x01) should be present.
    expect(encoded).not.toContain(0x08);
  });
});

describe("decodeExecuteRequest — edge cases", () => {
  it("handles truncated length-delimited field", () => {
    // Field 1, wire type 2, length 100 but only 3 bytes of data.
    const data = new Uint8Array([0x0a, 0x64, 0x41, 0x42, 0x43]);
    const result = decodeExecuteRequest(data);
    // Should stop parsing gracefully, not crash.
    expect(result.plugin_ref).toBe("");
  });

  it("decodes empty message", () => {
    const result = decodeExecuteRequest(new Uint8Array(0));
    expect(result.instance_id).toBe("");
    expect(result.attempt).toBe(0);
  });

  it("skips unknown field numbers", () => {
    // Field 99, wire type 2, length 2, "XX" — should be ignored.
    const enc = new TextEncoder();
    const parts: Uint8Array[] = [];
    // Field 3: plugin_ref = "ok"
    parts.push(new Uint8Array([0x1a, 0x02, ...enc.encode("ok")]));
    // Field 99 (tag = 99<<3|2 = 794): unknown, should skip
    // 794 as varint: 794 & 0x7f = 26 | 0x80 = 154, 794>>7 = 6 → [154, 6]
    parts.push(new Uint8Array([154, 6, 0x02, ...enc.encode("XX")]));

    const total = parts.reduce((s, p) => s + p.length, 0);
    const data = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { data.set(p, off); off += p.length; }

    const result = decodeExecuteRequest(data);
    expect(result.plugin_ref).toBe("ok");
  });
});

describe("decodeExecuteRequest — varint edge cases", () => {
  it("decodes a 5-byte varint (shift=28 path)", () => {
    // Encode attempt field (field 8, varint) with a value that requires 5 bytes.
    // Value: 0xFFFFFFFF (max uint32) as varint = [0xFF, 0xFF, 0xFF, 0xFF, 0x0F]
    // Field 8, wire type 0 → tag byte = 0x40
    const data = new Uint8Array([0x40, 0xFF, 0xFF, 0xFF, 0xFF, 0x0F]);
    const result = decodeExecuteRequest(data);
    // 0xFFFFFFFF as unsigned 32-bit = 4294967295
    expect(result.attempt).toBe(4294967295);
  });
});

describe("decodeExecuteRequest — varint overflow", () => {
  it("throws RangeError on varint with too many continuation bytes", () => {
    // 10 continuation bytes (all with high bit set) exceeds shift > 63.
    // Field 8 (attempt), wire type 0, tag = 0x40.
    // Then 10 bytes with continuation bit, which causes shift to exceed 63.
    const data = new Uint8Array([
      0x40, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x01,
    ]);
    expect(() => decodeExecuteRequest(data)).toThrow(RangeError);
  });
});

describe("encodeGetSchemasResponse — multiple schemas", () => {
  it("encodes two schemas", () => {
    const schema1: NodeSchemaWire = {
      plugin_ref: "plugin:a", name: "A", description: "", category: "",
      icon: "", color: "", node_kind: "action", docs: "", image_url: "",
      inputs_json: "", outputs_json: "", parameters_json: "",
      capability_ports_json: "", settings_json: "", provides_capability: "",
    };
    const schema2: NodeSchemaWire = {
      plugin_ref: "plugin:b", name: "B", description: "", category: "",
      icon: "", color: "", node_kind: "trigger", docs: "", image_url: "",
      inputs_json: "", outputs_json: "", parameters_json: "",
      capability_ports_json: "", settings_json: "", provides_capability: "",
    };
    const encoded = encodeGetSchemasResponse([schema1, schema2]);
    const text = new TextDecoder().decode(encoded);
    expect(text).toContain("plugin:a");
    expect(text).toContain("plugin:b");
  });
});
