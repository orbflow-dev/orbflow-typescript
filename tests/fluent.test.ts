import { describe, expect, it } from "vitest";
import { orbflow } from "../src/functional.js";
import { Field } from "../src/fields.js";

describe("orbflow() fluent builder", () => {
  it("builds a plugin with one action", () => {
    const plugin = orbflow("test-plugin", "1.0.0")
      .author("Test")
      .category("utility")
      .icon("zap")
      .action("greet", {
        inputs: [Field.string("name").required()],
        outputs: [Field.string("greeting")],
        run: async ({ input }) => ({ greeting: `Hello, ${input.name}!` }),
      })
      .build();

    expect(plugin.meta.name).toBe("test-plugin");
    expect(plugin.meta.version).toBe("1.0.0");
    expect(plugin.meta.author).toBe("Test");
    expect(plugin.meta.category).toBe("utility");
    expect(plugin.actions).toHaveLength(1);
    expect(plugin.actions[0].ref).toBe("plugin:greet");
    expect(plugin.actions[0].name).toBe("Greet");
    expect(plugin.actions[0].nodeKind).toBe("action");
  });

  it("auto-generates ref from key", () => {
    const plugin = orbflow("test", "1.0.0")
      .action("send-email", {
        run: async () => ({}),
      })
      .build();

    expect(plugin.actions[0].ref).toBe("plugin:send-email");
    expect(plugin.actions[0].name).toBe("Send Email");
  });

  it("supports custom name override", () => {
    const plugin = orbflow("test", "1.0.0")
      .action("fetch", {
        name: "HTTP Request",
        run: async () => ({}),
      })
      .build();

    expect(plugin.actions[0].name).toBe("HTTP Request");
  });

  it("supports multiple actions", () => {
    const plugin = orbflow("math", "1.0.0")
      .action("add", { run: async () => ({}) })
      .action("multiply", { run: async () => ({}) })
      .action("factorial", { run: async () => ({}) })
      .build();

    expect(plugin.actions).toHaveLength(3);
    expect(plugin.actions.map((a) => a.ref)).toEqual([
      "plugin:add",
      "plugin:multiply",
      "plugin:factorial",
    ]);
  });

  it("supports trigger nodes", () => {
    const plugin = orbflow("test", "1.0.0")
      .trigger("on-webhook", {
        outputs: [Field.object("payload")],
        run: async () => ({}),
      })
      .build();

    expect(plugin.actions[0].nodeKind).toBe("trigger");
    expect(plugin.actions[0].ref).toBe("plugin:on-webhook");
  });

  it("resolves Field builders in inputs/outputs/parameters", () => {
    const plugin = orbflow("test", "1.0.0")
      .action("test", {
        inputs: [Field.string("a").required(), Field.number("b").default(0)],
        outputs: [Field.string("result")],
        parameters: [
          Field.string("model").default("gpt-4").enum("gpt-4", "gpt-3.5"),
          Field.credential("api_key").types("openai"),
        ],
        run: async () => ({}),
      })
      .build();

    const action = plugin.actions[0];
    expect(action.inputs).toHaveLength(2);
    expect(action.inputs![0].required).toBe(true);
    expect(action.outputs).toHaveLength(1);
    expect(action.parameters).toHaveLength(2);
    expect(action.parameters![1].type).toBe("credential");
    expect(action.parameters![1].credential_type).toBe("openai");
  });

  it("sets plugin description", () => {
    const plugin = orbflow("test", "1.0.0")
      .description("A test plugin")
      .action("a", { run: async () => ({}) })
      .build();
    expect(plugin.meta.description).toBe("A test plugin");
  });

  it("throws without actions", () => {
    expect(() => orbflow("test", "1.0.0").build()).toThrow("no actions");
  });

  it("chains are immutable-friendly", () => {
    const base = orbflow("test", "1.0.0");
    const a = base.action("a", { run: async () => ({}) });
    const b = a.action("b", { run: async () => ({}) });
    // Both a and b point to the same builder, so b has 2 actions.
    const plugin = b.build();
    expect(plugin.actions).toHaveLength(2);
  });
});
