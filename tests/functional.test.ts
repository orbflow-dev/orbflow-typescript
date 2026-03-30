import { describe, expect, it } from "vitest";
import { createPlugin, defineAction, defineTrigger } from "../src/functional.js";

describe("defineAction", () => {
  it("creates an action with defaults", () => {
    const action = defineAction({
      ref: "plugin:test",
      name: "Test",
      execute: async () => ({ ok: true }),
    });
    expect(action.ref).toBe("plugin:test");
    expect(action.nodeKind).toBe("action");
  });

  it("throws without ref", () => {
    expect(() =>
      defineAction({ ref: "", name: "Test", execute: async () => ({}) }),
    ).toThrow("ref is required");
  });

  it("throws without execute", () => {
    expect(() =>
      defineAction({
        ref: "plugin:test",
        name: "Test",
        execute: undefined as never,
      }),
    ).toThrow("execute handler is required");
  });
});

describe("defineTrigger", () => {
  it("sets nodeKind to trigger", () => {
    const trigger = defineTrigger({
      ref: "plugin:on-event",
      name: "On Event",
      execute: async () => ({}),
    });
    expect(trigger.nodeKind).toBe("trigger");
  });
});

describe("createPlugin", () => {
  it("creates a plugin definition", () => {
    const plugin = createPlugin({
      name: "test-plugin",
      version: "1.0.0",
      author: "Test",
      actions: [
        defineAction({
          ref: "plugin:test",
          name: "Test",
          execute: async () => ({}),
        }),
      ],
    });
    expect(plugin.meta.name).toBe("test-plugin");
    expect(plugin.meta.version).toBe("1.0.0");
    expect(plugin.actions).toHaveLength(1);
  });

  it("throws without name", () => {
    expect(() =>
      createPlugin({
        name: "",
        version: "1.0.0",
        actions: [
          defineAction({
            ref: "plugin:test",
            name: "Test",
            execute: async () => ({}),
          }),
        ],
      }),
    ).toThrow("name is required");
  });

  it("throws without actions", () => {
    expect(() =>
      createPlugin({ name: "test", version: "1.0.0", actions: [] }),
    ).toThrow("at least one action");
  });
});
