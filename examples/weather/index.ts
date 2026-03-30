// Example Orbflow plugin: Weather Forecast
//
// Run with: npx tsx examples/weather/index.ts

import { orbflow, Field, serve } from "../../src/index.js";

const plugin = orbflow("orbflow-weather", "1.0.0")
  .author("Orbflow Examples")
  .category("utility")
  .icon("cloud")
  .description("Get weather forecasts using a simple keyword model.")
  .action("weather-forecast", {
    name: "Weather Forecast",
    description: "Get the weather forecast for a city.",
    inputs: [
      Field.string("city").required().label("City Name"),
    ],
    outputs: [
      Field.number("temperature").label("Temperature"),
      Field.string("condition").label("Condition"),
      Field.string("city").label("City"),
    ],
    parameters: [
      Field.string("units").default("fahrenheit").enum("fahrenheit", "celsius"),
    ],
    run: async ({ input, parameters }) => {
      const city = input.city as string;
      const units = (parameters.units as string) ?? "fahrenheit";

      // Simulated weather data.
      const baseTemp = city.length * 7 + 40;
      const temp =
        units === "celsius"
          ? Math.round(((baseTemp - 32) * 5) / 9)
          : baseTemp;

      const conditions = ["sunny", "cloudy", "rainy", "snowy", "windy"];
      const condition = conditions[city.length % conditions.length];

      return { temperature: temp, condition, city };
    },
  })
  .build();

serve(plugin, { port: 50052 });
