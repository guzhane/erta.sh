// Serializes data for a <script type="application/ld+json"> block. No astro: imports, so `node --test` can run it.

/**
 * JSON with every "<" written as <, so no value can close the script element ("</script>") or open an HTML
 * comment ("<!--"). JSON parsers read < as "<", so the data is unchanged.
 */
export function jsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
