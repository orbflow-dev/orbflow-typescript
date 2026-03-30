import { describe, expect, it } from "vitest";
import { getCredential, parseExecuteRequest, serializeResult } from "../src/convert.js";

describe("parseExecuteRequest", () => {
  it("parses all fields", () => {
    const ctx = parseExecuteRequest(
      "inst-1",
      "node-1",
      "plugin:test",
      '{"key":"value"}',
      '{"text":"hello"}',
      '{"threshold":0.8}',
      '{"db":{"host":"localhost"}}',
      2,
    );
    expect(ctx.instanceId).toBe("inst-1");
    expect(ctx.nodeId).toBe("node-1");
    expect(ctx.pluginRef).toBe("plugin:test");
    expect(ctx.attempt).toBe(2);
    expect(ctx.config).toEqual({ key: "value" });
    expect(ctx.input).toEqual({ text: "hello" });
    expect(ctx.parameters).toEqual({ threshold: 0.8 });
    expect(ctx.capabilities).toEqual({ db: { host: "localhost" } });
  });

  it("handles empty JSON strings", () => {
    const ctx = parseExecuteRequest("i", "n", "p", "", "", "", "", 0);
    expect(ctx.config).toEqual({});
    expect(ctx.input).toEqual({});
    expect(ctx.parameters).toEqual({});
    expect(ctx.capabilities).toEqual({});
  });

  it("handles invalid JSON strings gracefully", () => {
    const ctx = parseExecuteRequest("i", "n", "p", "{bad}", "not json", "[", "!", 0);
    expect(ctx.config).toEqual({});
    expect(ctx.input).toEqual({});
    expect(ctx.parameters).toEqual({});
    expect(ctx.capabilities).toEqual({});
  });
});

describe("serializeResult", () => {
  it("serializes dict result", () => {
    const { dataJson, error } = serializeResult({ result: "ok" });
    expect(JSON.parse(dataJson)).toEqual({ result: "ok" });
    expect(error).toBe("");
  });

  it("serializes ActionResult with data", () => {
    const { dataJson, error } = serializeResult({ data: { value: 42 } });
    expect(JSON.parse(dataJson)).toEqual({ value: 42 });
    expect(error).toBe("");
  });

  it("serializes ActionResult with error", () => {
    const { dataJson, error } = serializeResult({
      error: "something failed",
    });
    expect(dataJson).toBe("");
    expect(error).toBe("something failed");
  });

  it("serializes void/undefined", () => {
    const { dataJson, error } = serializeResult(undefined);
    expect(dataJson).toBe("");
    expect(error).toBe("");
  });

  it("serializes null", () => {
    const { dataJson, error } = serializeResult(null as unknown as void);
    expect(dataJson).toBe("");
    expect(error).toBe("");
  });

  it("treats plain dict with error key as data, not ActionResult", () => {
    const { dataJson, error } = serializeResult({
      error: "some value",
      other: "data",
    });
    // Has extra keys beyond data/error, so it's a plain dict — not ActionResult.
    expect(JSON.parse(dataJson)).toEqual({ error: "some value", other: "data" });
    expect(error).toBe("");
  });

  it("treats { data, error } only keys as ActionResult", () => {
    const { dataJson, error } = serializeResult({
      data: { value: 1 },
      error: "fail",
    });
    expect(JSON.parse(dataJson)).toEqual({ value: 1 });
    expect(error).toBe("fail");
  });
});

describe("getCredential", () => {
  const baseCtx = {
    instanceId: "i",
    nodeId: "n",
    pluginRef: "p",
    attempt: 0,
    config: {} as Record<string, unknown>,
    input: {},
    parameters: {} as Record<string, unknown>,
    capabilities: {},
  };

  it("returns value from config", () => {
    const ctx = { ...baseCtx, config: { api_key: "sk-123" } };
    expect(getCredential(ctx, "api_key")).toBe("sk-123");
  });

  it("falls back to parameters", () => {
    const ctx = { ...baseCtx, parameters: { api_key: "sk-456" } };
    expect(getCredential(ctx, "api_key")).toBe("sk-456");
  });

  it("returns default when missing", () => {
    expect(getCredential(baseCtx, "api_key", "default")).toBe("default");
  });

  it("returns empty string credential (does not skip falsy)", () => {
    const ctx = { ...baseCtx, config: { api_key: "" } };
    expect(getCredential(ctx, "api_key", "fallback")).toBe("");
  });

  it("skips non-string values in config", () => {
    const ctx = { ...baseCtx, config: { api_key: 42 }, parameters: { api_key: "real" } };
    expect(getCredential(ctx, "api_key")).toBe("real");
  });
});
