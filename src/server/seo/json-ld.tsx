/**
 * Server component that prints a JSON-LD block into the HTML the server sends.
 * Owner: Discovery. Usage: <JsonLd data={pollJsonLd(view)} />
 */
import { serializeJsonLd } from "./poll";

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
