# KL Stage — KL Stadium & Arena Concert Directory

A dark, premium concert-discovery website listing stadiums, arenas, concert halls and
event venues across **Kuala Lumpur** (primary), the **Greater Klang Valley**
(Petaling Jaya, Shah Alam, Subang Jaya, Serdang, Genting Highlands, Putrajaya)
and **Penang** (George Town, Bayan Lepas, Gelugor, Butterworth, Batu Kawan).
Listings are filled through **March 2027** (with NEXZ — May 2027 — already included).

No build step. Open `index.html`, or serve the folder:

```powershell
python -m http.server 8000
# then visit http://localhost:8000
```

## What's inside

| File | Purpose |
|---|---|
| `index.html` | App shell (header, footer, search) |
| `assets/data.js` | **The database** — structured collections (see below) |
| `assets/app.js` | Router, pages, filters, calendar, compare, shortlist |
| `assets/style.css` | Dark editorial theme (black/charcoal, amber accent) |

## Pages

- **Home** — featured upcoming concerts, December 2026 ("this month"), latest
  announcements (by `added` date), popular venues.
- **Venues** — directory cards with search, filters (type / coverage / city /
  indoor-outdoor) and sorting (popularity, capacity, name, upcoming events).
- **Venue detail** — specs, capacities with confidence labels, schematic
  seating/floor plan, facilities, transport + parking, embedded Google Map,
  upcoming and past events.
- **Events** — filter by artist/event text, category, venue, coverage, sales
  status, and browse-by-month chips.
- **Event detail** — dates, promoter, ticketing platform, published prices,
  countdown, official ticket + announcement links, venue transport, related shows.
- **Calendar** — monthly grid (Dec 2026 → Mar 2027 filled, plus May 2027 NEXZ) with day drill-down.
- **Compare** — any 3 venues side by side (capacity, type, transport, parking…).
- **Shortlist** — saved venues/events in `localStorage`.
- **Data & Sources** — accuracy policy, collection counts, official sources.

## Data model (`assets/data.js`)

Separate collections, ready for manual entry or a future automated collector:

- `VENUES[]` — id, name, **aliases** (former/alternate names), category,
  region (`Kuala Lumpur` vs `Greater Klang Valley` vs `Penang`), city, address, GPS coords,
  website, operator, seated/standing capacity, indoor/outdoor, seating & stage
  config, parking, stations, facilities, `capacityConfidence`, `sourceUrl`,
  `lastVerified`.
- `EVENTS[]` — title, artist, category, venueId, start/end dates, show time,
  promoter, ticketing platform, `priceFrom` (published prices only, else `null`),
  status (`On Sale` / `Sold Out` / `Completed` / `Postponed` / `Cancelled`),
  ticket + announcement + source URLs, `added`, `lastVerified`.
- `ORGANISERS[]`, `TICKETING_PLATFORMS[]` — promoter/seller registries with URLs.
- Artists are indexed from events at runtime; venue aliases live on each venue.

Venue categories: National Stadiums · Indoor Arenas · Concert Halls ·
Multipurpose Event Halls · Exhibition & Convention Centres ·
Outdoor Event Grounds · Performing Arts Centres.

## Accuracy policy

Dates, prices and capacities come from official venue/promoter/ticketing sources and
carry a `lastVerified` date. Where an operator publishes no single capacity
(multi-hall convention centres), the directory shows **TBC** rather than inventing a
figure. Completed/rescheduled shows (e.g. Blue: Feb 2026 → Jan 2027) stay in the
historical record. The seed snapshot was verified **10–11 Dec 2026**; the app judges
upcoming vs completed against that snapshot date (`SNAPSHOT_DATE` in `app.js`), so
update it when you refresh listings.

## Adding data

1. **New venue:** append an object to `VENUES` with a unique `id`, real
   `sourceUrl`, and `capacityConfidence` (`Operator-published` /
   `Venue-published` / `Estimated — verify` / `TBC — multi-hall venue`).
2. **New event:** append to `EVENTS`; set `priceFrom` only if officially published,
   otherwise `null` + `priceNote: "See official seller"`. Link `ticketUrl` to the
   authorised seller only.
3. **Duplicate guard:** before adding, search `artists + venue + date` — the app
   derives artist pages from events, so near-duplicates are easy to spot in Events
   search.

## Notes

- Photos are generic Unsplash venue/concert photography (illustrative), not the
  actual venues. Seating plans are schematics by venue type — the official plan is
  issued per event by the seller.
- Maps use Google Maps embeds (needs internet); everything else works offline.
