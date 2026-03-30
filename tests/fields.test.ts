import { describe, expect, it } from "vitest";
import { Field, resolveField, resolveFields } from "../src/fields.js";

describe("Field builders", () => {
  it("Field.string creates a string field", () => {
    const f = Field.string("name").build();
    expect(f).toEqual({ key: "name", type: "string" });
  });

  it("Field.number with default", () => {
    const f = Field.number("count").default(10).build();
    expect(f).toEqual({ key: "count", type: "number", default: 10 });
  });

  it("Field.string with all options", () => {
    const f = Field.string("email")
      .required()
      .label("Email Address")
      .description("Your email")
      .build();
    expect(f.key).toBe("email");
    expect(f.type).toBe("string");
    expect(f.required).toBe(true);
    expect(f.label).toBe("Email Address");
    expect(f.description).toBe("Your email");
  });

  it("Field.string with enum", () => {
    const f = Field.string("color").enum("red", "green", "blue").build();
    expect(f.enum).toEqual(["red", "green", "blue"]);
  });

  it("Field.credential with types", () => {
    const f = Field.credential("api_key")
      .types("openai", "anthropic")
      .label("API Key")
      .build();
    expect(f.type).toBe("credential");
    expect(f.credential_type).toBe("openai,anthropic");
    expect(f.label).toBe("API Key");
  });

  it("Field.boolean", () => {
    const f = Field.boolean("verbose").default(false).build();
    expect(f.type).toBe("boolean");
    expect(f.default).toBe(false);
  });

  it("Field.array and Field.object", () => {
    expect(Field.array("items").build().type).toBe("array");
    expect(Field.object("config").build().type).toBe("object");
  });
});

describe("Field builders — additional types", () => {
  it("Field.select creates a select field", () => {
    const f = Field.select("mode").enum("fast", "slow").build();
    expect(f.type).toBe("select");
    expect(f.enum).toEqual(["fast", "slow"]);
  });

  it("Field.code creates a code field", () => {
    expect(Field.code("script").build().type).toBe("code");
  });

  it("Field.json creates a json field", () => {
    expect(Field.json("payload").build().type).toBe("json");
  });

  it("Field.textarea creates a textarea field", () => {
    expect(Field.textarea("body").build().type).toBe("textarea");
  });

  it("Field.password creates a password field", () => {
    expect(Field.password("secret").build().type).toBe("password");
  });
});

describe("resolveField", () => {
  it("resolves a FieldBuilder to FieldDef", () => {
    const builder = Field.string("name").required();
    const def = resolveField(builder);
    expect(def.key).toBe("name");
    expect(def.required).toBe(true);
  });

  it("passes through a raw FieldDef", () => {
    const raw = { key: "x", type: "string" as const };
    expect(resolveField(raw)).toBe(raw);
  });
});

describe("resolveFields", () => {
  it("returns undefined for empty array", () => {
    expect(resolveFields([])).toBeUndefined();
  });

  it("returns undefined for undefined input", () => {
    expect(resolveFields(undefined)).toBeUndefined();
  });

  it("resolves mixed builders and raw defs", () => {
    const result = resolveFields([
      Field.string("a").required(),
      { key: "b", type: "number" },
    ]);
    expect(result).toHaveLength(2);
    expect(result![0].key).toBe("a");
    expect(result![0].required).toBe(true);
    expect(result![1].key).toBe("b");
  });
});
