import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as http2 from "node:http2";
import * as net from "node:net";
import { createPlugin, defineAction, serve } from "../src/index.js";

// -- Test plugin -----------------------------------------------------------

const testPlugin = createPlugin({
  name: "integration-test-plugin",
  version: "0.1.0",
  author: "Test",
  category: "testing",
  icon: "flask",
  actions: [
    defineAction({
      ref: "plugin:echo",
      name: "Echo",
      inputs: [{ key: "message", type: "string", required: true }],
      outputs: [{ key: "echoed", type: "string" }],
      execute: async (ctx) => ({
        echoed: ctx.input.message as string,
      }),
    }),
    defineAction({
      ref: "plugin:add",
      name: "Add",
      inputs: [
        { key: "a", type: "number", required: true },
        { key: "b", type: "number", required: true },
      ],
      outputs: [{ key: "sum", type: "number" }],
      execute: async (ctx) => ({
        sum: (ctx.input.a as number) + (ctx.input.b as number),
      }),
    }),
    defineAction({
      ref: "plugin:throw",
      name: "Throw",
      execute: async () => {
        throw new Error("intentional test error");
      },
    }),
  ],
});

// -- gRPC client helpers ---------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeVarint(value: number): Uint8Array {
  const bytes: number[] = [];
  while (value > 0x7f) {
    bytes.push((value & 0x7f) | 0x80);
    value >>>= 7;
  }
  bytes.push(value & 0x7f);
  return new Uint8Array(bytes);
}

function encodeStringField(fn: number, value: string): Uint8Array {
  if (!value) return new Uint8Array(0);
  const encoded = encoder.encode(value);
  const tag = encodeVarint((fn << 3) | 2);
  const len = encodeVarint(encoded.length);
  const result = new Uint8Array(tag.length + len.length + encoded.length);
  result.set(tag, 0);
  result.set(len, tag.length);
  result.set(encoded, tag.length + len.length);
  return result;
}

function encodeIntField(fn: number, value: number): Uint8Array {
  if (value === 0) return new Uint8Array(0);
  const tag = encodeVarint((fn << 3) | 0);
  const val = encodeVarint(value);
  const result = new Uint8Array(tag.length + val.length);
  result.set(tag, 0);
  result.set(val, tag.length);
  return result;
}

function buildExecuteRequest(
  pluginRef: string,
  inputJson: string,
): Uint8Array {
  const parts = [
    encodeStringField(3, pluginRef),
    encodeStringField(5, inputJson),
  ];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    result.set(p, offset);
    offset += p.length;
  }
  return result;
}

function grpcFrame(data: Uint8Array): Buffer {
  const frame = Buffer.alloc(5 + data.length);
  frame[0] = 0;
  frame.writeUInt32BE(data.length, 1);
  frame.set(data, 5);
  return frame;
}

function decodeStringFields(data: Uint8Array): Record<number, string | number> {
  const fields: Record<number, string | number> = {};
  let offset = 0;
  while (offset < data.length) {
    let tagValue = 0;
    let shift = 0;
    while (offset < data.length) {
      const byte = data[offset++];
      tagValue |= (byte & 0x7f) << shift;
      if (!(byte & 0x80)) break;
      shift += 7;
    }
    const fn = tagValue >> 3;
    const wt = tagValue & 0x07;
    if (wt === 2) {
      let length = 0;
      shift = 0;
      while (offset < data.length) {
        const byte = data[offset++];
        length |= (byte & 0x7f) << shift;
        if (!(byte & 0x80)) break;
        shift += 7;
      }
      fields[fn] = decoder.decode(data.subarray(offset, offset + length));
      offset += length;
    } else if (wt === 0) {
      let val = 0;
      shift = 0;
      while (offset < data.length) {
        const byte = data[offset++];
        val |= (byte & 0x7f) << shift;
        if (!(byte & 0x80)) break;
        shift += 7;
      }
      fields[fn] = val;
    }
  }
  return fields;
}

// -- Helpers ---------------------------------------------------------------

function getEphemeralPort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

async function grpcCall(
  port: number,
  path: string,
  body: Uint8Array,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const client = http2.connect(`http://127.0.0.1:${port}`);
    const stream = client.request({
      ":method": "POST",
      ":path": path,
      "content-type": "application/grpc+proto",
      te: "trailers",
    });

    stream.write(grpcFrame(body));
    stream.end();

    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("end", () => {
      client.close();
      const full = Buffer.concat(chunks);
      // Strip gRPC frame header (5 bytes).
      const message = full.length > 5 ? full.subarray(5) : new Uint8Array(0);
      resolve(new Uint8Array(message));
    });
    stream.on("error", reject);
  });
}

// -- Tests -----------------------------------------------------------------

describe("TypeScript SDK Integration", () => {
  let port: number;
  let serverAbort: AbortController;

  beforeAll(async () => {
    port = await getEphemeralPort();
    // Start server in background (non-blocking).
    serverAbort = new AbortController();
    const servePromise = serve(testPlugin, { host: "127.0.0.1", port });
    // Give server time to start.
    await new Promise((r) => setTimeout(r, 200));
  });

  afterAll(() => {
    // Send SIGINT to trigger shutdown.
    process.emit("SIGINT" as never);
  });

  it("Execute: echo action", async () => {
    const reqBody = buildExecuteRequest(
      "plugin:echo",
      JSON.stringify({ message: "hello from vitest" }),
    );
    const response = await grpcCall(port, "/orbflow.plugin.v1.OrbflowPlugin/Execute", reqBody);
    const fields = decodeStringFields(response);
    const dataJson = fields[1] as string;
    expect(dataJson).toBeTruthy();
    const data = JSON.parse(dataJson);
    expect(data.echoed).toBe("hello from vitest");
  });

  it("Execute: add action", async () => {
    const reqBody = buildExecuteRequest(
      "plugin:add",
      JSON.stringify({ a: 10, b: 32 }),
    );
    const response = await grpcCall(port, "/orbflow.plugin.v1.OrbflowPlugin/Execute", reqBody);
    const fields = decodeStringFields(response);
    const data = JSON.parse(fields[1] as string);
    expect(data.sum).toBe(42);
  });

  it("Execute: unknown ref returns error", async () => {
    const reqBody = buildExecuteRequest("plugin:nonexistent", "{}");
    const response = await grpcCall(port, "/orbflow.plugin.v1.OrbflowPlugin/Execute", reqBody);
    const fields = decodeStringFields(response);
    const error = fields[2] as string;
    expect(error).toContain("unknown plugin_ref");
  });

  it("GetSchemas returns schemas for both actions", async () => {
    const response = await grpcCall(
      port,
      "/orbflow.plugin.v1.OrbflowPlugin/GetSchemas",
      new Uint8Array(0),
    );
    expect(response.length).toBeGreaterThan(0);
    const raw = decoder.decode(response);
    expect(raw).toContain("plugin:echo");
    expect(raw).toContain("plugin:add");
  });

  it("HealthCheck returns healthy", async () => {
    const response = await grpcCall(
      port,
      "/orbflow.plugin.v1.OrbflowPlugin/HealthCheck",
      new Uint8Array(0),
    );
    const fields = decodeStringFields(response);
    expect(fields[1]).toBe(1); // healthy = true
    expect(fields[2]).toBe("0.1.0"); // version
  });

  it("rejects non-gRPC content type with 415", async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const client = http2.connect(`http://127.0.0.1:${port}`);
      const stream = client.request({
        ":method": "POST",
        ":path": "/orbflow.plugin.v1.OrbflowPlugin/Execute",
        "content-type": "application/json",
      });
      stream.on("response", (headers) => {
        client.close();
        resolve(headers[":status"] as number);
      });
      stream.on("error", reject);
      stream.end();
    });
    expect(status).toBe(415);
  });

  it("rejects compressed gRPC frames", async () => {
    const grpcStatus = await new Promise<string>((resolve, reject) => {
      const client = http2.connect(`http://127.0.0.1:${port}`);
      const stream = client.request({
        ":method": "POST",
        ":path": "/orbflow.plugin.v1.OrbflowPlugin/Execute",
        "content-type": "application/grpc+proto",
      });
      // Send a frame with compression flag = 1.
      const frame = Buffer.alloc(10);
      frame[0] = 1; // compressed
      frame.writeUInt32BE(4, 1);
      stream.write(frame);
      stream.end();

      stream.on("response", (headers) => {
        client.close();
        resolve(headers["grpc-status"] as string);
      });
      stream.on("error", reject);
    });
    expect(grpcStatus).toBe("12"); // UNIMPLEMENTED
  });

  it("returns grpc INTERNAL for unknown RPC path", async () => {
    const response = await grpcCall(
      port,
      "/orbflow.plugin.v1.OrbflowPlugin/NonExistent",
      new Uint8Array(0),
    );
    const fields = decodeStringFields(response);
    expect(fields[2]).toContain("unknown RPC");
  });

  it("returns grpc INTERNAL for malformed protobuf (varint overflow)", async () => {
    // Send a message with a varint that has too many continuation bytes,
    // causing decodeExecuteRequest to throw RangeError.
    // This exercises the handleAndRespond catch block (server.ts lines 171-179).
    const malformed = new Uint8Array([
      0x40, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x01,
    ]);
    const grpcStatus = await new Promise<string>((resolve, reject) => {
      const client = http2.connect(`http://127.0.0.1:${port}`);
      const stream = client.request({
        ":method": "POST",
        ":path": "/orbflow.plugin.v1.OrbflowPlugin/Execute",
        "content-type": "application/grpc+proto",
        te: "trailers",
      });
      stream.write(grpcFrame(malformed));
      stream.end();
      stream.on("response", (headers) => {
        client.close();
        resolve(headers["grpc-status"] as string);
      });
      stream.on("error", reject);
    });
    expect(grpcStatus).toBe("13"); // INTERNAL
  });

  it("handles action that throws an exception", async () => {
    const reqBody = buildExecuteRequest("plugin:throw", "{}");
    const response = await grpcCall(port, "/orbflow.plugin.v1.OrbflowPlugin/Execute", reqBody);
    const fields = decodeStringFields(response);
    const error = fields[2] as string;
    expect(error).toContain("intentional test error");
    // data_json should be empty on error
    expect(fields[1] ?? "").toBe("");
  });
});
