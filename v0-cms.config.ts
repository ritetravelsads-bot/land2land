import { defaultSchema, defineCollection, defineConfig } from "v0-cms/config"

export default defineConfig({
  collections: {
    guides: defineCollection({
      label: "Haryana Guides",
      schema: defaultSchema,
    }),
  },
})
