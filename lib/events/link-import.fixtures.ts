// Fixture HTML for link-import.test.ts - never a real network call
// (AGENTS.md). Each fixture is a minimal page with the JSON-LD an import
// from that host would realistically carry.
import type { FetchLike, FetchResponseLike } from "./link-import";

function okResponse(text: string): FetchResponseLike {
  return { ok: true, status: 200, text: async () => text };
}

function notFoundResponse(): FetchResponseLike {
  return { ok: false, status: 404, text: async () => "" };
}

export const FIXTURE_URLS = {
  luma: "https://lu.ma/demo-pitch-night",
  meetup: "https://www.meetup.com/faro-corredores/events/123456789/",
  eventbrite: "https://www.eventbrite.com/e/cena-de-founders-tickets-987654321",
  partiful: "https://partiful.com/e/demoAsado",
  genericJsonLd: "https://www.example-venue.com/eventos/asado-de-verano",
  noEventData: "https://www.example.com/blog/post-sin-evento",
  notFound: "https://www.example.com/this-page-does-not-exist",
} as const;

const LUMA_HTML = `<!doctype html><html><head>
  <meta property="og:title" content="demo pitch night" />
  <script type="application/ld+json">
    { "@context": "https://schema.org", "@type": "Event", "name": "demo pitch night",
      "startDate": "2027-01-15T20:00:00-03:00", "endDate": "2027-01-15T22:00:00-03:00",
      "location": { "@type": "Place", "name": "Luma HQ", "address": "Av. Siempre Viva 742" },
      "image": "https://images.lu.ma/demo-pitch-night.jpg" }
  </script>
</head><body></body></html>`;

const MEETUP_HTML = `<!doctype html><html><head>
  <meta property="og:title" content="corredores de faro: 10k del sábado" />
  <script type="application/ld+json">
    { "@context": "https://schema.org", "@type": "Event", "name": "corredores de faro: 10k del sábado",
      "startDate": "2027-01-17T08:00:00-03:00",
      "location": { "@type": "Place", "name": "Parque General San Martín" },
      "image": { "@type": "ImageObject", "url": "https://secure.meetupstatic.com/photos/event/demo.jpg" } }
  </script>
</head><body></body></html>`;

const EVENTBRITE_HTML = `<!doctype html><html><head>
  <meta property="og:title" content="cena de founders" />
  <script type="application/ld+json">
    [{ "@context": "https://schema.org", "@type": "Event", "name": "cena de founders",
      "startDate": "2027-01-20T21:00:00-03:00", "endDate": "2027-01-20T23:30:00-03:00",
      "location": { "@type": "Place", "address": { "streetAddress": "Av. Las Heras 1234", "addressLocality": "Mendoza" } },
      "image": ["https://img.evbuc.com/demo-cena.jpg"] }]
  </script>
</head><body></body></html>`;

const PARTIFUL_HTML = `<!doctype html><html><head>
  <meta property="og:title" content="asado de los viernes" />
  <script type="application/ld+json">
    { "@context": "https://schema.org", "@type": "Event", "name": "asado de los viernes",
      "startDate": "2027-01-22T19:30:00-03:00",
      "location": "cowork centro" }
  </script>
</head><body></body></html>`;

// A generic page using JSON-LD's @graph shape (common on sites generated
// by a CMS), not a recognised host - labelled "otra web" by detectSourceSite.
const GENERIC_JSON_LD_HTML = `<!doctype html><html><head>
  <script type="application/ld+json">
    { "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", "name": "eventos" },
      { "@type": "Event", "name": "asado de verano", "startDate": "2027-02-01T20:00:00-03:00",
        "location": { "@type": "Place", "name": "quinta El Alamo" } }
    ] }
  </script>
</head><body></body></html>`;

// A real page with no event markup at all - link import must fall back to
// manual entry with a message (ticket 006 acceptance criteria).
const NO_EVENT_DATA_HTML = `<!doctype html><html><head>
  <meta property="og:title" content="un posteo cualquiera" />
</head><body><p>esto no es un evento.</p></body></html>`;

const FIXTURES: Record<string, string> = {
  [FIXTURE_URLS.luma]: LUMA_HTML,
  [FIXTURE_URLS.meetup]: MEETUP_HTML,
  [FIXTURE_URLS.eventbrite]: EVENTBRITE_HTML,
  [FIXTURE_URLS.partiful]: PARTIFUL_HTML,
  [FIXTURE_URLS.genericJsonLd]: GENERIC_JSON_LD_HTML,
  [FIXTURE_URLS.noEventData]: NO_EVENT_DATA_HTML,
};

/** A FetchLike backed entirely by the fixtures above - no network, ever. */
export const fixtureFetch: FetchLike = async (url: string) => {
  if (url === FIXTURE_URLS.notFound) return notFoundResponse();
  const html = FIXTURES[url];
  if (html === undefined) return notFoundResponse();
  return okResponse(html);
};
