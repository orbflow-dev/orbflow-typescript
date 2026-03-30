import { describe, expect, it } from "vitest";
import { buildNodeSchema, buildAllSchemas } from "../src/schema.js";
import type { ActionDef, PluginMeta } from "../src/types.js";

const pluginMeta: PluginMeta = {
  name: "test-plugin",
  version: "1.0.0",
  author: "Test",
  category: "testing",
  icon: "flask",
};

const actionDef: ActionDef = {
  ref: "plugin:test-action",
  name: "Test Action",
  description: "A test action",
  inputs: [
    { key: "text", type: "string", required: true, label: "Text" },
    { key: "count", type: "number", label: "Count" },
  ],
  outputs: [{ key: "result", type: "string", label: "Result" }],
  execute: async () => ({}),
};

describe("buildNodeSchema", () => {
  it("sets basic fields", () => {
    const schema = buildNodeSchema(actionDef, pluginMeta);
    expect(schema.plugin_ref).toBe("plugin:test-action");
    expect(schema.name).toBe("Test Action");
    expect(schema.description).toBe("A test action");
    expect(schema.category).toBe("testing");
    expect(schema.icon).toBe("flask");
    expect(schema.node_kind).toBe("action");
  });

  it("serializes inputs_json", () => {
    const schema = buildNodeSchema(actionDef, pluginMeta);
    const inputs = JSON.parse(schema.inputs_json);
    expect(inputs).toHaveLength(2);
    expect(inputs[0].key).toBe("text");
    expect(inputs[0].required).toBe(true);
  });

  it("serializes outputs_json", () => {
    const schema = buildNodeSchema(actionDef, pluginMeta);
    const outputs = JSON.parse(schema.outputs_json);
    expect(outputs).toHaveLength(1);
    expect(outputs[0].key).toBe("result");
  });

  it("returns empty string for empty fields", () => {
    const empty: ActionDef = {
      ref: "plugin:empty",
      name: "Empty",
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(empty, pluginMeta);
    expect(schema.inputs_json).toBe("");
    expect(schema.outputs_json).toBe("");
    expect(schema.parameters_json).toBe("");
  });

  it("uses sorted keys in JSON", () => {
    const schema = buildNodeSchema(actionDef, pluginMeta);
    const inputs = JSON.parse(schema.inputs_json);
    for (const field of inputs) {
      const keys = Object.keys(field);
      expect(keys).toEqual([...keys].sort());
    }
  });
});

describe("buildNodeSchema — capability ports", () => {
  it("serializes capabilityPorts to JSON", () => {
    const action: ActionDef = {
      ref: "plugin:db-query",
      name: "DB Query",
      capabilityPorts: [
        { key: "db", capability_type: "postgres", required: true, description: "Database connection" },
        { key: "cache", capability_type: "redis" },
      ],
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, pluginMeta);
    const ports = JSON.parse(schema.capability_ports_json);
    expect(ports).toHaveLength(2);
    expect(ports[0].capability_type).toBe("postgres");
    expect(ports[0].required).toBe(true);
    expect(ports[0].description).toBe("Database connection");
    expect(ports[1].capability_type).toBe("redis");
    expect(ports[1].required).toBeUndefined();
  });

  it("returns empty string for no capability ports", () => {
    const schema = buildNodeSchema(actionDef, pluginMeta);
    expect(schema.capability_ports_json).toBe("");
  });

  it("serializes providesCapability", () => {
    const action: ActionDef = {
      ref: "plugin:pg-connect",
      name: "PG Connect",
      providesCapability: "postgres",
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, pluginMeta);
    expect(schema.provides_capability).toBe("postgres");
  });
});

describe("buildNodeSchema — optional fields", () => {
  it("uses action-level icon and color over plugin defaults", () => {
    const action: ActionDef = {
      ref: "plugin:custom",
      name: "Custom",
      icon: "star",
      color: "#ff0000",
      docs: "https://example.com/docs",
      imageUrl: "https://example.com/image.png",
      nodeKind: "trigger",
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, pluginMeta);
    expect(schema.icon).toBe("star");
    expect(schema.color).toBe("#ff0000");
    expect(schema.docs).toBe("https://example.com/docs");
    expect(schema.image_url).toBe("https://example.com/image.png");
    expect(schema.node_kind).toBe("trigger");
  });
});

describe("buildNodeSchema — field serialization branches", () => {
  it("serializes field with description, default, enum, and credential_type", () => {
    const action: ActionDef = {
      ref: "plugin:full-field",
      name: "Full Field",
      inputs: [
        {
          key: "model",
          label: "Model",
          type: "string",
          required: true,
          description: "The model to use",
          default: "gpt-4",
          enum: ["gpt-4", "gpt-3.5"],
          credential_type: "openai",
        },
      ],
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, pluginMeta);
    const inputs = JSON.parse(schema.inputs_json);
    expect(inputs[0].description).toBe("The model to use");
    expect(inputs[0].default).toBe("gpt-4");
    expect(inputs[0].enum).toEqual(["gpt-4", "gpt-3.5"]);
    expect(inputs[0].credential_type).toBe("openai");
    expect(inputs[0].required).toBe(true);
  });

  it("defaults type to string when omitted", () => {
    const action: ActionDef = {
      ref: "plugin:no-type",
      name: "No Type",
      inputs: [{ key: "x" }],
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, pluginMeta);
    const inputs = JSON.parse(schema.inputs_json);
    expect(inputs[0].type).toBe("string");
  });

  it("defaults category to empty when plugin has none", () => {
    const meta: PluginMeta = { name: "bare", version: "1.0.0", author: "T" };
    const action: ActionDef = {
      ref: "plugin:x",
      name: "X",
      execute: async () => ({}),
    };
    const schema = buildNodeSchema(action, meta);
    expect(schema.category).toBe("");
    expect(schema.icon).toBe("");
  });
});

describe("buildAllSchemas", () => {
  it("builds schemas for multiple actions", () => {
    const action2: ActionDef = {
      ref: "plugin:other",
      name: "Other",
      execute: async () => ({}),
    };
    const schemas = buildAllSchemas(pluginMeta, [actionDef, action2]);
    expect(schemas).toHaveLength(2);
    expect(schemas[0].plugin_ref).toBe("plugin:test-action");
    expect(schemas[1].plugin_ref).toBe("plugin:other");
  });
});
