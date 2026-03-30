// Copyright 2026 The Orbflow Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * Fluent field definition helpers.
 *
 * Instead of verbose objects, use chainable builders:
 *
 * ```ts
 * Field.string("name").required().label("Full Name")
 * Field.number("count").default(10).description("How many")
 * Field.credential("api_key").types("openai", "anthropic")
 * ```
 */

import type { FieldDef } from "./types.js";

class FieldBuilder {
  private readonly def: FieldDef;

  constructor(key: string, type: FieldDef["type"] = "string") {
    this.def = { key, type };
  }

  /** Mark this field as required. */
  required(): this {
    this.def.required = true;
    return this;
  }

  /** Set the display label. */
  label(label: string): this {
    this.def.label = label;
    return this;
  }

  /** Set the description / help text. */
  description(desc: string): this {
    this.def.description = desc;
    return this;
  }

  /** Set the default value (for parameters). */
  default(value: unknown): this {
    this.def.default = value;
    return this;
  }

  /** Set dropdown options. */
  enum(...options: string[]): this {
    this.def.enum = options;
    return this;
  }

  /** Set accepted credential types (for credential fields). */
  types(...credentialTypes: string[]): this {
    this.def.credential_type = credentialTypes.join(",");
    return this;
  }

  /** Finalize and return the FieldDef. */
  build(): FieldDef {
    return { ...this.def };
  }
}

/**
 * Fluent field definition factory.
 *
 * @example
 * ```ts
 * import { Field } from "@orbflow/sdk";
 *
 * Field.string("name").required().label("Name")
 * Field.number("count").default(10)
 * Field.boolean("verbose")
 * Field.object("config")
 * Field.array("items")
 * Field.credential("api_key").types("openai", "anthropic")
 * ```
 */
export const Field = {
  string: (key: string) => new FieldBuilder(key, "string"),
  number: (key: string) => new FieldBuilder(key, "number"),
  boolean: (key: string) => new FieldBuilder(key, "boolean"),
  object: (key: string) => new FieldBuilder(key, "object"),
  array: (key: string) => new FieldBuilder(key, "array"),
  credential: (key: string) => new FieldBuilder(key, "credential"),
  /** Dropdown select field. */
  select: (key: string) => new FieldBuilder(key, "select"),
  /** Code editor field. */
  code: (key: string) => new FieldBuilder(key, "code"),
  /** JSON editor field. */
  json: (key: string) => new FieldBuilder(key, "json"),
  /** Multi-line text field. */
  textarea: (key: string) => new FieldBuilder(key, "textarea"),
  /** Password (masked) field. */
  password: (key: string) => new FieldBuilder(key, "password"),
};

/** A field definition or a builder that produces one. */
export type FieldInput = FieldDef | FieldBuilder;

/**
 * Convert a FieldBuilder or FieldDef to a FieldDef.
 * Accepts either raw objects or builder instances.
 */
export function resolveField(field: FieldInput): FieldDef {
  if (field instanceof FieldBuilder) {
    return field.build();
  }
  return field;
}

/**
 * Resolve an array of fields (builders or raw objects).
 */
export function resolveFields(
  fields?: FieldInput[],
): FieldDef[] | undefined {
  if (!fields || fields.length === 0) return undefined;
  return fields.map(resolveField);
}
