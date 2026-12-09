# SixtyOne

Live results for the 2026 New Zealand general election (Saturday 7 November 2026).
It tracks who can reach a 61-seat majority, shows every electorate on a map, and charts
how the night unfolded. Once the official count is in, that's what it shows, with what
changed since election night ([docs/official-results.md](docs/official-results.md)).

- **Race to 61**: seat strip with the usual blocs, plus a Build-a-government game.
- **Map**: all 64 general and 7 Māori electorates, coloured by the candidate or party
  in front, with close-ups of Auckland, Hamilton, Wellington and Christchurch.
- **Trends**: party vote and seats over the night, and each electorate's candidate race
  over time.
- **Nail-biters**: the closest electorate races right now.
- **Booth by booth** (`src/components/booth-explorer.tsx`): each electorate page maps
  every voting place that took its votes, sized by votes and coloured by who came first,
  or shaded by one candidate's or party's share. Hidden until booth results are imported
  (`pnpm booths:import`).
- **Standout voting places** (`src/lib/standouts.ts`): places where a candidate or party
  did far better than across the rest of the electorate, at the top of each electorate's
  booth list, plus the biggest across the country and each party's best place on the home
  page. The rules are deliberately simple (enough votes, home electorate only, no mobile
  teams, a big enough gap) so the page can say exactly how places were picked. They're
  written out, with the reasons, at the top of that file.
- **Your new Parliament** (`/parliament`, `src/lib/parliament.ts`): every MP worked out
  from electorate winners and party lists, marked new or returning against the outgoing
  Parliament (`src/data/outgoing-mps.ts`), plus who's leaving. Sort by list rank, by
  name, or by how each MP did in the electorate they stood in (candidate vote or party
  vote). The special votes what-if and knife-edge seats name who'd come in or drop out.
- **Links and sharing**: every section heading links to itself (`/page#id`), and most
  have a share button (`src/components/share-button.tsx`): the share sheet on phones, or
  copy the link on a computer. Any voting place can be shared too. See "Sharing and SEO"
  below for how the links get their own previews.
- **Split votes**: electorates where the candidate and party votes went different ways, and
  the winners with the biggest personal vote over their party.
- **Your electorates**: star electorates to follow them side by side on `/favourites`.
  Favourites live in the browser (localStorage), so the page is one cached page for
  everyone and costs nothing extra per visitor.
- **Special votes what-if** (`src/lib/specials.ts`): once election night's count is done, apply
  how special votes leaned in 2017, 2020 or 2023 to project the official result, plus the
  seats that are closest to changing hands. Hidden once the official count is in.
- **Official results** (`src/lib/stage.ts`): every snapshot records which count it's
  from. When the official count lands it becomes the result everywhere, and a "What
  changed since election night" section covers seats, party vote shares and electorates
  that changed hands. Election night stays in the charts, with the official result as a
  dot at the end. The count is committed as `imports/official-<year>.json` and loaded on
  deploy.

## Getting started

```bash
pnpm install
cp .env.example .env.local      # point DATABASE_URL at Postgres
pnpm db:migrate                 # create tables
pnpm simulate                   # fake an election night (until real results exist)
pnpm dev
```

Useful scripts:

| Command | What it does |
| --- | --- |
| `pnpm scrape` | One scrape of the live feed (add `--force` to ignore If-Modified-Since) |
| `pnpm simulate` | Wipes stored results and simulates a whole night (`--until 0.5`, `--seed 7`, `--steps 20`) |
| `pnpm simulate --official` | Adds a simulated official count to the stored results, replacing any earlier one |
| `pnpm map:build` | Rebuilds the electorate map from Stats NZ boundaries (`--refresh` to re-download) |
| `pnpm booths:build` | Parses and geocodes booth results from the files in `data/` (see the script's header) |
| `pnpm booths:import` | Loads `data/booths-*.csv` into Postgres (a dry run until you add `--write`) |
| `pnpm official:distil` | Turns saved official results pages (`data/official-<year>/`) into `imports/official-<year>.json` |
| `pnpm official:import` | Loads the newest `imports/official-*.json` as the official count (a dry run until you add `--write`; the build runs it with `--write`) |
| `pnpm db:generate` / `db:migrate` | Drizzle migrations after editing `src/db/schema.ts` |

⚠️ `pnpm simulate` deletes all stored results (`--official` only deletes official ones). It refuses to run when
`VERCEL_ENV=production`, but double-check `DATABASE_URL` anyway.

## How it works

```
Electoral Commission feed ──(Vercel Cron, currently off)──▶ /api/cron/scrape
  media.election.net.nz/xml        If-Modified-Since, 75 small requests
                                              │
                                              ▼
                                         Postgres: one snapshot per feed update
                                              │  revalidateTag("results")
                                              ▼
              Cached pages ('use cache' + ISR) served from Vercel's CDN
                                              │
              Browsers poll /api/status (cached) and router.refresh() on change
```

- **Feed**: see [docs/electoral-commission-feed.md](docs/electoral-commission-feed.md)
  for the format, its quirks, and why we use `If-Modified-Since`.
- **Storage** (`src/db/schema.ts`): reference tables (parties, electorates,
  candidates), plus snapshot tables keyed by the feed's own `updated` timestamp, so
  repeated or overlapping scrapes never duplicate data. History charts come straight
  from the snapshots. Each snapshot has a `stage`, `preliminary` or `official`; pages
  show the latest stage there is.
- **Caching** (`src/lib/results.ts`): every query is a `'use cache: remote'` function
  tagged `results` (or `booths`), with the `results` and `booths` cacheLife profiles in
  `next.config.ts` as a safety net (daily and monthly). Remote, because plain
  `'use cache'` is per-instance memory on Vercel, so each page regeneration re-read the
  database, and that counts against Neon's monthly network transfer.
  All 71 electorate pages are prerendered via `generateStaticParams`. When the scraper
  stores something new it calls `revalidateTag("results", "max")`: visitors keep getting
  the cached page while a fresh one renders in the background. Postgres sees a handful
  of queries per scrape however many people are watching.
- **Live updates** (`src/components/live-status.tsx`): each page polls a tiny cached
  `/api/status` every 60 seconds and refreshes only when the feed has actually changed.
- **Map** (`scripts/build-map.ts`): official 2025 boundaries are clipped to the
  coastline, simplified, projected, and written to a content-hashed SVG sprite in
  `public/map/`. Pages draw electorates with `<use href="/map/electorates.<hash>.svg#e12">`,
  so the geometry is downloaded once and cached immutably, without any map library,
  tiles or paid service. It also writes each electorate's outline as GeoJSON for the
  booth map.
- **Booth map** (`src/components/booth-map-canvas.tsx`): MapLibre GL over
  [OpenFreeMap](https://openfreemap.org/) vector tiles (free, no API key), recoloured to
  the site palette. MapLibre only downloads when the map is about to scroll into view;
  the list of voting places beside it is server-rendered.
- **Sharing and SEO** (`src/lib/site.ts`, `src/lib/og.tsx`): every page has a canonical
  URL, a live description ("National-led 63 seats, Labour-led 57…") and a share image
  rendered from the current results (`/og`, `/og/electorates/<slug>`). The image URLs
  carry `?v=<results version>`, so Slack, iMessage, X and friends fetch a fresh preview
  after each update instead of reusing a cached one. Also `sitemap.xml`, `robots.txt`
  (previews are `noindex`), a web manifest and WebSite JSON-LD.
- **Share pages** (e.g. `src/app/party-vote/page.tsx`): the part of a link after `#`
  never reaches the server, so `/#party-vote` can't have its own preview. Sections worth
  a preview of their own get a share page instead: the same page, opened at that
  section (`ScrollToSection`), with its own image. Their canonical URL is the main page,
  so search engines see one page. There are share pages for the party vote, nail-biters,
  who's out, each electorate's party vote, and each voting place
  (`/electorates/<slug>/booths/<id>`). Other sections share a plain `#` link. There are
  thousands of voting places, so those pages render on first visit, and the first visit
  waits for the finished page, so link previews always get the place's own title and
  image.
- **Seats** (`src/lib/seats.ts`): the Commission's own allocation is used when it's
  published. Otherwise we project seats with Sainte-Laguë, the 5% / one-electorate
  threshold and overhang.

## Deploying to Vercel

1. **Database.** Neon via the Vercel Marketplace: serverless Postgres that autoscales for
   a traffic spike and has a built-in pooler. The app uses the pooled `DATABASE_URL`;
   migrations use `DATABASE_URL_UNPOOLED` when it's set. Both come from the Neon
   integration.
2. **Neon branches for previews.** Turn on database branching for Preview deployments in
   the Neon integration. Each preview then gets its own copy-on-write branch of
   production. This matters because **migrations run during every build**
   (`pnpm build` is `drizzle-kit migrate && next build`), so without branching a preview
   build would apply an unmerged migration to the production database. Branching also
   gives you a safe place for `pnpm simulate --allow-remote`.
3. **`CRON_SECRET`.** Set it to any long random string, for Production and Preview.
4. **Cron (currently off).** The Commission has taken the results feed down, so the
   schedule has been removed from `vercel.json`. The route still works if the feed comes
   back (e.g. for special votes): restore it by adding
   `"crons": [{ "path": "/api/cron/scrape", "schedule": "0 * * * *" }]` to
   `vercel.json`. Crons that run more than once a day need a Pro plan. Vercel only runs
   crons on the **production** deployment, so on a preview, call the route yourself.
   Unchanged files return `304`, so polling is polite. Open pages check `/api/status`
   every 5 minutes (`POLL_MS` in `src/components/live-status.tsx`). On a results day
   (election night, or the official count), set the schedule to `* * * * *` and
   `POLL_MS` to a minute.
5. **Official results.** If the feed publishes the official count, set
   `COUNT_STAGE=official` (Production, then redeploy) before the scrape that picks it up,
   so it's stored as official, and remove it once recounts are done. Otherwise import it from the Commission's statistics pages: see
   [docs/official-results.md](docs/official-results.md).
6. **Warm-up.** After a deploy, run one scrape so reference data and results load:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://<deployment>/api/cron/scrape?force=1`

The build prerenders pages from Postgres. An empty database builds fine, with empty
states until the first scrape.

## Data and licences

- Results: [Electoral Commission media feed](https://media.election.net.nz/xml/).
- Booth results: the Electoral Commission's per-electorate voting place statistics,
  geocoded with [LINZ NZ Addresses](https://data.linz.govt.nz/layer/105689-nz-addresses/)
  (CC BY 4.0). Both live in the gitignored `data/` directory.
- Booth map tiles: [OpenFreeMap](https://openfreemap.org/), © OpenMapTiles, ©
  OpenStreetMap contributors (ODbL).
- Electorate boundaries: Stats NZ / Representation Commission 2025, via Stats NZ's
  ArcGIS services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The
  coastline comes from Stats NZ's clipped SA3 2023 layer.

More ideas: [docs/ideas.md](docs/ideas.md).
