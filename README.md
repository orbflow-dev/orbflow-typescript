# @orbflow/sdk

TypeScript SDK for building [Orbflow](https://github.com/orbflow-dev/orbflow) workflow plugins.

Build custom action and trigger nodes that integrate with the Orbflow visual workflow builder and execution engine. No protobuf code generation required.

## Installation

```bash
npm install @orbflow/sdk
```

**Requirements:** Node.js >= 18.0.0

## Quick Start

```typescript
import { orbflow, Field, serve } from "@orbflow/sdk";

const plugin = orbflow("my-plugin", "1.0.0")
  .author("Your Name")
  .category("utility")
  .icon("zap")
  .action("greet", {
    inputs: [Field.string("name").required().label("Name")],
    outputs: [Field.string("greeting")],
    run: async ({ input }) => ({
      greeting: `Hello, ${input.name}!`,
    }),
  })
  .build();

serve(plugin);
```

Run it:

```bash
npx tsx my-plugin.ts
# [orbflow-sdk] Plugin 'my-plugin' v1.0.0 serving on 0.0.0.0:50051 (1 actions)
```

The engine discovers and communicates with your plugin over gRPC automatically.

## API Reference

### `orbflow(name, version)` — Fluent Builder (Recommended)

Creates a plugin builder with chainable methods.

```typescript
const plugin = orbflow("my-plugin", "1.0.0")
  .author("Your Name")              // Plugin author
  .category("utility")              // Marketplace category
  .icon("cloud")                    // Lucide icon name
  .description("Does cool things")  // Description
  .action("my-action", { ... })     // Add action node
  .trigger("my-trigger", { ... })   // Add trigger node
  .build();                         // Finalize → PluginDefinition
```

### Action/Trigger Options

```typescript
.action("send-email", {
  name: "Send Email",                          // Display name (auto-capitalized from key if omitted)
  description: "Send an email via SMTP",       // Help text
  inputs:     [Field.string("to").required()], // Input fields from upstream nodes
  outputs:    [Field.boolean("sent")],         // Output fields for downstream nodes
  parameters: [Field.string("subject")],       // Static config set in the builder UI
  icon: "mail",                                // Override plugin icon
  color: "#FF6D5A",                            // Node color in builder
  run: async (ctx) => {                        // Handler function
    // ctx.input    — data from upstream nodes
    // ctx.parameters — static config from builder
    // ctx.config   — resolved credentials + config
    // ctx.capabilities — capability node outputs
    return { sent: true };
  },
})
```

### `Field` — Field Builder

Fluent field definitions with chainable methods:

```typescript
Field.string("name")           // String field
Field.number("count")          // Number field
Field.boolean("verbose")       // Boolean field
Field.object("config")         // Object (JSON) field
Field.array("items")           // Array field
Field.credential("api_key")    // Credential reference
Field.select("mode")           // Dropdown select
Field.code("script")           // Code editor
Field.json("payload")          // JSON editor
Field.textarea("body")         // Multi-line text
Field.password("secret")       // Masked input
```

All field types support these chainable methods:

```typescript
Field.string("name")
  .required()                  // Mark as mandatory
  .label("Full Name")         // Display label
  .description("Enter name")  // Help text
  .default("World")           // Default value
  .enum("a", "b", "c")       // Dropdown options
```

Credential fields accept type filtering:

```typescript
Field.credential("api_key").types("openai", "anthropic")
```

### `serve(plugin, options?)` — gRPC Server

Starts the gRPC server. Blocks until SIGTERM/SIGINT.

```typescript
serve(plugin);

// With options:
serve(plugin, {
  host: "0.0.0.0",        // Bind address (default: "0.0.0.0")
  port: 50051,             // gRPC port (default: 50051)
  shutdownTimeoutMs: 5000, // Graceful shutdown timeout (default: 5000)
});
```

### `getCredential(ctx, key, defaultValue?)` — Credential Helper

Safely extract a resolved credential value from the execution context:

```typescript
import { getCredential } from "@orbflow/sdk";

.action("call-api", {
  inputs: [Field.credential("api_key").types("openai").required()],
  run: async (ctx) => {
    const apiKey = getCredential(ctx, "api_key");
    // Use apiKey to call external service...
  },
})
```

### Object API (Alternative)

For users who prefer plain objects over the fluent builder:

```typescript
import { createPlugin, defineAction, serve } from "@orbflow/sdk";

const plugin = createPlugin({
  name: "my-plugin",
  version: "1.0.0",
  actions: [
    defineAction({
      ref: "plugin:greet",
      name: "Greet",
      inputs: [{ key: "name", type: "string", required: true }],
      outputs: [{ key: "greeting", type: "string" }],
      execute: async (ctx) => ({
        greeting: `Hello, ${ctx.input.name}!`,
      }),
    }),
  ],
});

serve(plugin);
```

## Handler Context (`ExecuteContext`)

Every action/trigger handler receives an `ExecuteContext`:

| Property | Type | Description |
|----------|------|-------------|
| `instanceId` | `string` | Workflow execution instance ID |
| `nodeId` | `string` | This node's ID in the workflow |
| `pluginRef` | `string` | Action ref (e.g., `"plugin:greet"`) |
| `attempt` | `number` | Retry attempt (0-based) |
| `input` | `Record<string, unknown>` | Data from upstream nodes |
| `parameters` | `Record<string, unknown>` | Static config from builder UI |
| `config` | `Record<string, unknown>` | Resolved credentials + config |
| `capabilities` | `Record<string, unknown>` | Capability node outputs |

## Return Values

Handlers can return data in three ways:

```typescript
// 1. Plain object (most common) — becomes the node's output
run: async (ctx) => ({ result: "hello" })

// 2. ActionResult — explicit data + error
run: async (ctx) => ({ data: { result: "hello" }, error: "" })

// 3. void — no output (side-effect only nodes)
run: async (ctx) => { /* fire and forget */ }
```

## Examples

### Weather Forecast Plugin

```typescript
import { orbflow, Field, serve } from "@orbflow/sdk";

const plugin = orbflow("orbflow-weather", "1.0.0")
  .author("Orbflow Examples")
  .category("utility")
  .icon("cloud")
  .description("Get weather forecasts.")
  .action("weather-forecast", {
    name: "Weather Forecast",
    description: "Get the weather forecast for a city.",
    inputs: [Field.string("city").required().label("City Name")],
    outputs: [
      Field.number("temperature").label("Temperature"),
      Field.string("condition").label("Condition"),
      Field.string("city").label("City"),
    ],
    parameters: [
      Field.string("units")
        .default("fahrenheit")
        .enum("fahrenheit", "celsius"),
    ],
    run: async ({ input, parameters }) => {
      const city = input.city as string;
      const units = (parameters.units as string) ?? "fahrenheit";
      const response = await fetch(
        `https://api.weather.example/v1/forecast?city=${encodeURIComponent(city)}&units=${units}`
      );
      const data = await response.json();
      return {
        temperature: data.temp,
        condition: data.condition,
        city,
      };
    },
  })
  .build();

serve(plugin, { port: 50052 });
```

### Database Query Plugin (with Capabilities)

```typescript
import { orbflow, Field, serve } from "@orbflow/sdk";

const plugin = orbflow("orbflow-db-tools", "1.0.0")
  .author("Orbflow Examples")
  .category("data")
  .icon("database")
  .action("run-query", {
    name: "Run SQL Query",
    inputs: [Field.string("query").required().label("SQL Query")],
    outputs: [Field.array("rows"), Field.number("row_count")],
    parameters: [Field.credential("db").types("postgres").required()],
    run: async ({ input, config }) => {
      // config contains the resolved credential values
      const rows = await executeQuery(config.db as string, input.query as string);
      return { rows, row_count: rows.length };
    },
  })
  .build();

serve(plugin);
```

### Multi-Action Plugin

```typescript
import { orbflow, Field, serve } from "@orbflow/sdk";

const plugin = orbflow("orbflow-text-utils", "1.0.0")
  .author("Orbflow Examples")
  .category("utility")
  .icon("type")
  .action("uppercase", {
    inputs: [Field.string("text").required()],
    outputs: [Field.string("result")],
    run: async ({ input }) => ({
      result: (input.text as string).toUpperCase(),
    }),
  })
  .action("word-count", {
    inputs: [Field.string("text").required()],
    outputs: [Field.number("count")],
    run: async ({ input }) => ({
      count: (input.text as string).split(/\s+/).filter(Boolean).length,
    }),
  })
  .action("replace", {
    inputs: [Field.string("text").required()],
    outputs: [Field.string("result")],
    parameters: [
      Field.string("find").required(),
      Field.string("replace_with").default(""),
    ],
    run: async ({ input, parameters }) => ({
      result: (input.text as string).replaceAll(
        parameters.find as string,
        parameters.replace_with as string
      ),
    }),
  })
  .build();

serve(plugin);
```

## How It Works

```
┌─────────────────┐          gRPC (http2)          ┌──────────────────┐
│  Orbflow Engine  │  ◄──────────────────────────►  │  Your Plugin     │
│                  │  Execute / GetSchemas / Health  │  (this SDK)      │
└─────────────────┘                                 └──────────────────┘
```

1. Your plugin starts a gRPC server using `serve()`
2. The Orbflow engine discovers the plugin and calls `GetSchemas` to learn about available nodes
3. When a workflow executes your node, the engine calls `Execute` with the input data
4. Your handler processes the data and returns results
5. The engine continues the workflow with your output

The SDK handles all gRPC protocol details internally using a hand-rolled protobuf codec — no `protoc` or `buf generate` needed.

## Development

```bash
npm install          # Install dependencies
npm test             # Run tests
npm run build        # Compile TypeScript
npm run lint         # Type-check without emitting
```

## License

[Apache-2.0](LICENSE)
