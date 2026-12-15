/* KL STAGE — app logic. Data lives in assets/data.js.
   Listing snapshot: events are judged upcoming/completed against
   SNAPSHOT_DATE so the directory reads consistently (15 Dec 2026,
   the last-verified date of the Cycle 1 refresh). */
(function () {
  "use strict";

  const SNAPSHOT_DATE = "2026-12-15";
  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const MONTHS_S = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const DOW = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

  /* ---------- helpers ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const parseD = (iso) => { const [y,m,d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const isoOf = (dt) => dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  const SNAP = parseD(SNAPSHOT_DATE);
  const fmtDate = (iso) => { const d = parseD(iso); return d.getDate() + " " + MONTHS_S[d.getMonth()] + " " + d.getFullYear(); };
  const fmtRange = (ev) => {
    if (ev.start === ev.end) return fmtDate(ev.start);
    const a = parseD(ev.start), b = parseD(ev.end || ev.start);
    const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    return a.getDate() + " " + MONTHS_S[a.getMonth()] + (sameMonth ? "" : " " + a.getFullYear()) + " – " + fmtDate(ev.end);
  };
  const fmtNum = (n) => n == null ? "TBC" : n.toLocaleString("en-MY");
  const capLabel = (v) => v.seated == null && v.standing == null ? "Capacity TBC" : (v.seated ? fmtNum(v.seated) + " seats" : fmtNum(v.standing) + " standing");

  const venueById = new Map(VENUES.map(v => [v.id, v]));
  const eventById = new Map(EVENTS.map(e => [e.id, e]));

  function eventEnd(ev) { return parseD(ev.end || ev.start); }
  function isPast(ev) { return ev.status === "Completed" || eventEnd(ev) < SNAP; }
  function isUpcoming(ev) { return !isPast(ev); }
  function eventDays(ev) {
    const out = []; let d = parseD(ev.start); const end = parseD(ev.end || ev.start);
    let guard = 0;
    while (d <= end && guard++ < 40) { out.push(isoOf(d)); const n = new Date(d); n.setDate(n.getDate() + 1); d = n; }
    return out;
  }
  function eventsOn(iso) { return EVENTS.filter(ev => eventDays(ev).includes(iso)); }
  function upcomingEvents(list) { return (list || EVENTS).filter(isUpcoming).sort((a,b) => a.start.localeCompare(b.start)); }
  function pastEvents(list) { return (list || EVENTS).filter(isPast).sort((a,b) => b.start.localeCompare(a.start)); }
  function venueEvents(id) { return EVENTS.filter(e => e.venueId === id); }
  function countdown(ev) {
    const days = Math.round((parseD(ev.start) - SNAP) / 86400000);
    if (isPast(ev)) return "Held";
    if (days < 0) return "On now";
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    return "In " + days + " days";
  }
  function statusPill(ev) {
    const map = { "Sold Out": "pill rose", "On Sale": "pill teal", "Completed": "pill dim", "Postponed": "pill accent", "Cancelled": "pill rose", "Upcoming": "pill accent" };
    const label = isUpcoming(ev) && ev.status === "Completed" ? "Upcoming" : ev.status;
    return '<span class="' + (map[label] || "pill") + '">' + esc(label) + "</span>";
  }
  function priceHTML(ev) {
    if (ev.priceFrom != null) return '<span class="price">RM' + fmtNum(ev.priceFrom) + ' <span>from</span></span>';
    return '<span class="muted small">' + esc(ev.priceNote || "See official seller") + "</span>";
  }
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* ---------- shortlist (localStorage) ---------- */
  const SL_KEY = "klstage_shortlist_v1";
  function loadShortlist() { try { return JSON.parse(localStorage.getItem(SL_KEY)) || { venues: [], events: [] }; } catch (e) { return { venues: [], events: [] }; } }
  let shortlist = loadShortlist();
  function saveShortlist() { try { localStorage.setItem(SL_KEY, JSON.stringify(shortlist)); } catch (e) {} updateSlCount(); }
  function updateSlCount() {
    const n = shortlist.venues.length + shortlist.events.length; const el = $("#shortlist-count");
    if (el) { el.hidden = n === 0; el.textContent = n; }
  }
  function toggleSave(kind, id) {
    const arr = shortlist[kind]; const i = arr.indexOf(id);
    if (i >= 0) { arr.splice(i, 1); toast("Removed from shortlist"); }
    else { arr.push(id); toast("Saved to shortlist"); }
    saveShortlist();
  }
  const isSaved = (kind, id) => shortlist[kind].includes(id);

  /* ---------- shared fragments ---------- */
  function venueImg(v) { return VENUE_IMAGES[v.category] || VENUE_IMAGES["Multipurpose Event Halls"]; }
  function eventImg(ev) { return EVENT_IMAGES[ev.img] || EVENT_IMAGES.pop; }
  function regionPill(v) {
    if (v.region === "Kuala Lumpur") return '<span class="pill accent">Kuala Lumpur</span>';
    if (v.region === "Penang") return '<span class="pill teal">Penang</span>';
    return '<span class="pill">Greater Klang Valley</span>';
  }

  function eventCard(ev) {
    const v = venueById.get(ev.venueId); const d = parseD(ev.start);
    const multi = ev.start !== ev.end;
    return '<article class="card">' +
      '<div class="card-media"><img loading="lazy" src="' + eventImg(ev) + '" alt="">' +
      '<div class="media-top">' + statusPill(ev) + '<button class="icon-btn ' + (isSaved("events", ev.id) ? "active" : "") + '" data-action="save-event" data-id="' + ev.id + '" aria-label="Save event" title="Save to shortlist">♥</button></div>' +
      '<div class="date-block"><span>' + MONTHS_S[d.getMonth()] + "</span><b>" + d.getDate() + "</b></div>" +
      (multi ? '<span class="pill stadium-tag">+ more dates</span>' : "") +
      "</div>" +
      '<div class="card-body">' +
      '<h3><a href="#/event/' + ev.id + '">' + esc(ev.title) + "</a></h3>" +
      '<div class="meta"><span>' + esc(ev.artist) + "</span><span class=\"dot\">" + esc(fmtRange(ev)) + (ev.time && !ev.time.includes("TBC") ? " · " + esc(ev.time) : "") + "</span></div>" +
      '<div class="meta"><span>⌖ ' + (v ? '<a href="#/venue/' + v.id + '" style="text-decoration:underline;text-underline-offset:3px">' + esc(v.name) + "</a> · " + esc(v.city) : esc(ev.venueId)) + "</span></div>" +
      '<div class="card-foot">' + priceHTML(ev) +
      '<a class="btn sm ' + (ev.status === "Sold Out" ? "" : "primary") + '" href="' + esc(ev.ticketUrl) + '" target="_blank" rel="noopener">Tickets ↗</a></div>' +
      "</div></article>";
  }

  function venueCard(v) {
    const up = upcomingEvents(venueEvents(v.id)).length;
    const totalCap = v.standing || v.seated;
    return '<article class="card">' +
      '<div class="card-media"><img loading="lazy" src="' + venueImg(v) + '" alt="">' +
      '<div class="media-top">' + regionPill(v) + '<button class="icon-btn ' + (isSaved("venues", v.id) ? "active" : "") + '" data-action="save-venue" data-id="' + v.id + '" aria-label="Save venue" title="Save to shortlist">♥</button></div>' +
      '<span class="pill stadium-tag">' + esc(v.indoor) + "</span></div>" +
      '<div class="card-body">' +
      '<div class="eyebrow" style="font-size:.62rem">' + esc(v.category) + "</div>" +
      '<h3><a href="#/venue/' + v.id + '">' + esc(v.name) + "</a></h3>" +
      '<div class="meta"><span>' + esc(v.city) + "</span></div>" +
      '<div class="meta"><span>Capacity: <b style="color:var(--ink)">' + esc(capLabel(v)) + "</b></span>" +
      (v.standing && v.seated ? '<span class="dot">Standing ' + fmtNum(v.standing) + "</span>" : "") + "</div>" +
      '<div class="card-foot"><span class="small muted">' + up + " upcoming in directory</span>" +
      '<span style="display:flex;gap:.4rem"><button class="btn sm ghost" data-action="compare-add" data-id="' + v.id + '">Compare</button>' +
      '<a class="btn sm" href="#/venue/' + v.id + '">Details</a></span></div>' +
      "</div></article>";
  }

  function eventRow(ev) {
    const v = venueById.get(ev.venueId); const d = parseD(ev.start);
    return '<a class="row-item" href="#/event/' + ev.id + '">' +
      '<div class="row-date"><span>' + MONTHS_S[d.getMonth()] + "</span><b>" + d.getDate() + "</b></div>" +
      '<div class="row-main"><h3>' + esc(ev.title) + "</h3>" +
      "<p>" + esc(ev.artist) + " · " + (v ? esc(v.name) + " — " + esc(v.city) : "") + " · " + esc(fmtRange(ev)) + "</p></div>" +
      '<span class="hide-sm hide-md">' + statusPill(ev) + "</span>" +
      '<span class="muted">›</span></a>';
  }

  /* ---------- seating-plan schematics (not official plans) ---------- */
  function seatPlanSVG(type, name) {
    const stage = '<rect x="160" y="14" width="80" height="20" rx="4" fill="#ffb000"/><text x="200" y="28" text-anchor="middle" font-size="9" font-weight="800" fill="#191200">STAGE</text>';
    let body = "";
    if (type === "stadium") {
      body = stage +
        '<ellipse cx="200" cy="130" rx="182" ry="102" fill="none" stroke="#3a3a40" stroke-width="16"/>' +
        '<ellipse cx="200" cy="130" rx="138" ry="74" fill="none" stroke="#2c2c31" stroke-width="12"/>' +
        '<rect x="118" y="66" width="164" height="128" rx="10" fill="#17452e" stroke="#2fae6b"/>' +
        '<text x="200" y="134" text-anchor="middle" font-size="10" fill="#d9f5e4" font-weight="700">FIELD</text>' +
        '<text x="200" y="224" text-anchor="middle" font-size="9" fill="#8f8e88">End-stage concert layout on the pitch — tiers wrap three sides</text>';
    } else if (type === "theatre") {
      body = stage +
        '<rect x="70" y="48" width="260" height="10" fill="#6b7280"/>' +
        [70, 92, 114, 136, 158].map((y, i) =>
          '<path d="M ' + (52 + i * 6) + " " + y + " Q 200 " + (y + 34) + " " + (348 - i * 6) + " " + y + '" fill="none" stroke="' + (i % 2 ? "#8a5a2b" : "#b03a3a") + '" stroke-width="13"/>'
        ).join("") +
        '<text x="200" y="222" text-anchor="middle" font-size="9" fill="#8f8e88">Raked stalls &amp; dress circle facing a proscenium stage</text>';
    } else if (type === "standing") {
      body = stage +
        '<rect x="52" y="52" width="296" height="104" rx="8" fill="#3b1d3a" stroke="#a855f7"/>' +
        '<text x="200" y="108" text-anchor="middle" font-size="11" fill="#f3e8ff" font-weight="800">STANDING FLOOR</text>' +
        '<rect x="52" y="166" width="296" height="34" rx="8" fill="#1f2a44" stroke="#60a5fa"/>' +
        '<text x="200" y="187" text-anchor="middle" font-size="9" fill="#dbeafe" font-weight="700">BALCONY SEATS + VIP BOXES (2F)</text>';
    } else if (type === "hall") {
      let tables = "";
      for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
        tables += '<rect x="' + (62 + c * 42) + '" y="' + (56 + r * 38) + '" width="32" height="26" rx="5" fill="#243b4d" stroke="#3b6ea5"/>';
      }
      body = stage + tables +
        '<text x="200" y="224" text-anchor="middle" font-size="9" fill="#8f8e88">Divisible flat-floor hall — rounds / theatre rows re-set per event</text>';
    } else { /* arena */
      body = stage +
        '<rect x="34" y="46" width="332" height="168" rx="14" fill="none" stroke="#3a3a40" stroke-width="14"/>' +
        '<rect x="104" y="66" width="192" height="128" rx="8" fill="#2b2b30" stroke="#55555e"/>' +
        '<rect x="34" y="46" width="44" height="168" fill="#7c2d12" opacity=".85"/>' +
        '<rect x="322" y="46" width="44" height="168" fill="#7c2d12" opacity=".85"/>' +
        '<text x="200" y="136" text-anchor="middle" font-size="11" fill="#e5e5e5" font-weight="800">ARENA FLOOR</text>' +
        '<text x="200" y="152" text-anchor="middle" font-size="9" fill="#9a9a94">standing / CAT seating per show</text>' +
        '<text x="200" y="230" text-anchor="middle" font-size="9" fill="#8f8e88">Retractable side seats + rear bowl — end-stage standard</text>';
    }
    return '<svg viewBox="0 0 400 240" style="width:100%;height:auto" role="img" aria-label="Schematic seating layout for ' + esc(name) + '">' + body + "</svg>";
  }

/* ---------- pages ---------- */
  function pageHome() {
    const up = upcomingEvents();
    const featured = up.filter(e => e.featured);
    const heroEv = featured[0] || up[0];
    const dec = up.filter(ev => ev.start.startsWith("2026-12") || ev.end.startsWith("2026-12"));
    const recent = [...EVENTS].sort((a,b) => b.added.localeCompare(a.added)).slice(0, 6);
    const popular = VENUES.filter(v => v.popular);
    const maxCap = Math.max(...VENUES.map(v => v.seated || v.standing || 0));
    const biggest = VENUES.find(v => (v.seated || 0) === maxCap);
    const heroV = venueById.get(heroEv.venueId);

    const html =
    '<section class="hero-bleed"><div class="hero"><div class="hero-bg" style="background-image:url(' + HERO_IMAGE + ')"></div>' +
    '<div class="container hero-in">' +
    '<div class="eyebrow">Kuala Lumpur · Klang Valley · Genting · Putrajaya · Penang</div>' +
    "<h1>Every big night in KL, <em>one directory.</em></h1>" +
    '<p class="lede">Stadiums, arenas, concert halls and theatres across Kuala Lumpur, the Greater Klang Valley and Penang — upcoming concerts, venue capacities, seating plans, transport, and links straight to official ticket sellers.</p>' +
    '<form class="hero-search" id="hero-form"><input id="hero-q" type="search" placeholder="Search artist, venue or event — e.g. BTS, Zepp, Westlife…" aria-label="Search"><button class="btn primary" type="submit">Search</button></form>' +
    '<div class="quick-chips">' +
      ["BTS","Westlife","Zepp KL","Jay Chou","beabadoobee","Arena of Stars"].map(q => '<button class="chip" data-action="quick-search" data-q="' + q + '">' + q + "</button>").join("") +
    "</div>" +
    '<div class="hero-stats">' +
      '<div class="stat"><b>' + VENUES.length + "</b><span>Venues listed</span></div>" +
      '<div class="stat"><b>' + up.length + "</b><span>Upcoming events</span></div>" +
      '<div class="stat"><b>' + fmtNum(maxCap) + "</b><span>Largest capacity — " + esc(biggest.name) + "</span></div>" +
      '<div class="stat"><b>' + new Set(VENUES.map(v => v.city.split("—")[0].trim())).size + "</b><span>Cities covered</span></div>" +
    "</div></div></div></section>" +

    '<section class="block" style="padding-top:2.2rem"><div class="section-head"><div><div class="eyebrow">Featured upcoming</div><h2 style="margin-top:.35rem">On the billboard now</h2></div><a class="btn sm" href="#/events">All events →</a></div>' +
    (heroEv ? featuredHTML(heroEv, heroV) : "") +
    '<div class="grid-events" style="margin-top:1rem">' + featured.slice(1, 5).map(eventCard).join("") + "</div></section>" +

    '<section class="block" style="padding-top:.5rem"><div class="grid-2">' +
      '<div><div class="section-head" style="margin-bottom:.9rem"><div><div class="eyebrow">December 2026</div><h2 style="margin-top:.35rem;font-size:1.6rem">Happening this month</h2></div><a class="btn sm ghost" href="#/calendar">Calendar →</a></div>' +
      '<div class="row-list">' + (dec.length ? dec.slice(0, 6).map(eventRow).join("") : '<div class="empty-state">Nothing listed for December in this snapshot.</div>') + "</div></div>" +
      '<div><div class="section-head" style="margin-bottom:.9rem"><div><div class="eyebrow">Just added</div><h2 style="margin-top:.35rem;font-size:1.6rem">Latest announcements</h2></div><a class="btn sm ghost" href="#/events">Browse all →</a></div>' +
      '<div class="row-list">' + recent.map(eventRow).join("") + "</div></div>" +
    "</div></section>" +

    '<section class="block" style="padding-top:.5rem"><div class="section-head"><div><div class="eyebrow">Venue directory</div><h2 style="margin-top:.35rem">Popular venues</h2><p>From the 85,500-seat National Stadium to sealed black-box halls — capacities, transport and seating layouts for every room that matters.</p></div><a class="btn sm" href="#/venues">All ' + VENUES.length + " venues →</a></div>" +
    '<div class="grid-venues">' + popular.slice(0, 6).map(venueCard).join("") + "</div></section>" +

    '<section class="block" style="padding-top:.5rem"><div class="panel" style="display:flex;gap:1.4rem;flex-wrap:wrap;align-items:center;justify-content:space-between">' +
      "<div><h3>Compare venues side by side</h3><p class=\"muted small\" style=\"max-width:52ch;margin:.3rem 0 0\">Capacity, category, indoor/outdoor, transport and upcoming-show counts — pick any venues and weigh the rooms before the tickets drop.</p></div>" +
      '<a class="btn primary" href="#/compare">Open comparison →</a></div></section>';

    $("#app").innerHTML = html;
    const form = $("#hero-form");
    if (form) form.addEventListener("submit", (e) => { e.preventDefault(); const q = $("#hero-q").value.trim(); if (q) { state.events.q = q; location.hash = "#/events"; } });
  }

  function featuredHTML(ev, v) {
    const d = parseD(ev.start);
    return '<div class="featured"><div class="featured-media"><img src="' + eventImg(ev) + '" alt="">' +
      '<div class="date-block" style="left:1rem;bottom:1rem"><span>' + MONTHS_S[d.getMonth()] + "</span><b>" + d.getDate() + "</b></div></div>" +
      '<div class="featured-body"><div style="display:flex;gap:.5rem;flex-wrap:wrap">' + statusPill(ev) + '<span class="pill accent">Featured</span><span class="pill dim">' + esc(countdown(ev)) + "</span></div>" +
      '<h3 style="font-size:1.5rem"><a href="#/event/' + ev.id + '">' + esc(ev.title) + "</a></h3>" +
      '<div class="meta"><span>' + esc(ev.artist) + "</span><span class=\"dot\">" + esc(fmtRange(ev)) + "</span><span class=\"dot\">" + (v ? esc(v.name) + ", " + esc(v.city) : "") + "</span></div>" +
      '<p class="muted" style="margin:0">' + esc(ev.desc) + "</p>" +
      '<div style="display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;margin-top:auto">' + priceHTML(ev) +
      '<a class="btn primary" href="' + esc(ev.ticketUrl) + '" target="_blank" rel="noopener">Official tickets ↗</a>' +
      '<a class="btn" href="#/event/' + ev.id + '">Event details</a></div></div></div>';
  }

  /* ----- Venues ----- */
  const state = {
    venues: { q: "", category: "", region: "", city: "", indoor: "", sort: "popular" },
    events: { q: "", category: "", venueId: "", region: "", status: "", month: "" },
    cal: null, compare: ["tm-stadium-nasional", "unifi-arena", "zepp-kl"], compareStates: ["", "", ""]
  };

  function pageVenues() {
    const cats = [...new Set(VENUES.map(v => v.category))];
    const cities = [...new Set(VENUES.map(v => v.city))].sort();
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Venue directory</div>' +
      '<div class="section-head"><div><div class="eyebrow">Venue directory</div><h2 style="margin-top:.35rem">Stadiums, arenas &amp; halls</h2><p>' + VENUES.length + " venues across Kuala Lumpur, the Greater Klang Valley and Penang. KL venues carry a gold badge; Klang Valley extended venues are grey, Penang venues teal.</p></div></div>" +
      '<div class="filter-bar" role="search">' +
        fieldHTML("vf-q", "Search venue name", "input", state.venues.q, 'placeholder="e.g. Axiata, Zepp, Merdeka…"') +
        fieldSel("vf-category", "Venue type", ["", ...cats], state.venues.category, "All types") +
        fieldSel("vf-region", "Coverage", ["", "Kuala Lumpur", "Greater Klang Valley", "Penang"], state.venues.region, "All coverage") +
        fieldSel("vf-city", "City / area", ["", ...cities], state.venues.city, "All cities") +
        fieldSel("vf-indoor", "Indoor / outdoor", ["", "Indoor", "Outdoor"], state.venues.indoor, "All") +
        fieldSel("vf-sort", "Sort by", [["popular", "Most popular"], ["capacity-desc", "Capacity: largest first"], ["capacity-asc", "Capacity: smallest first"], ["name", "Name A–Z"], ["events", "Most upcoming events"]], state.venues.sort, "") +
      "</div>" +
      '<p class="result-count" id="venue-count" style="margin:1rem 0 .8rem"></p>' +
      '<div class="grid-venues" id="venue-grid"></div>';
    bindFilters("venues", applyVenueFilters);
    applyVenueFilters();
  }

  function applyVenueFilters() {
    const f = state.venues;
    let list = VENUES.filter(v => {
      const hay = (v.name + " " + v.aliases.join(" ") + " " + v.city + " " + v.category).toLowerCase();
      return (!f.q || hay.includes(f.q.toLowerCase())) &&
        (!f.category || v.category === f.category) &&
        (!f.region || v.region === f.region) &&
        (!f.city || v.city === f.city) &&
        (!f.indoor || v.indoor === f.indoor);
    });
    const cap = (v) => Math.max(v.seated || 0, v.standing || 0);
    if (f.sort === "capacity-desc") list.sort((a,b) => cap(b) - cap(a));
    else if (f.sort === "capacity-asc") list.sort((a,b) => cap(a) - cap(b));
    else if (f.sort === "name") list.sort((a,b) => a.name.localeCompare(b.name));
    else if (f.sort === "events") list.sort((a,b) => upcomingEvents(venueEvents(b.id)).length - upcomingEvents(venueEvents(a.id)).length);
    else list.sort((a,b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0) || cap(b) - cap(a));
    $("#venue-count").textContent = list.length + " of " + VENUES.length + " venues" + (f.q || f.category || f.region || f.city || f.indoor ? " matching your filters" : "");
    $("#venue-grid").innerHTML = list.length ? list.map(venueCard).join("") : '<div class="empty-state" style="grid-column:1/-1">No venues match — try clearing a filter.</div>';
  }

  /* ----- Events ----- */
  function pageEvents() {
    const cats = [...new Set(EVENTS.map(e => e.category))].sort();
    const months = [...new Set(upcomingEvents().map(e => e.start.slice(0,7)))].sort();
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Events</div>' +
      '<div class="section-head"><div><div class="eyebrow">Concert &amp; event calendar</div><h2 style="margin-top:.35rem">Upcoming events</h2><p>Every listing links to the official promoter or authorised seller. “Completed” shows stay in the archive below the upcoming list.</p></div></div>' +
      '<div class="filter-bar" role="search">' +
        fieldHTML("ev-q","Search artist / event","input", state.events.q, 'placeholder="Artist or event name…"') +
        fieldSel("ev-category","Category", ["", ...cats], state.events.category, "All categories") +
        fieldSel("ev-venue","Venue", [["", "All venues"], ...VENUES.map(v => [v.id, v.name])], state.events.venueId, "", true) +
        fieldSel("ev-region","Coverage", ["", "Kuala Lumpur", "Greater Klang Valley", "Penang"], state.events.region, "All coverage") +
        fieldSel("ev-status","Sales status", ["", "On Sale", "Sold Out", "Upcoming", "Completed"], state.events.status, "Any status") +
        '<button class="btn sm ghost" data-action="clear-ev-filters" style="align-self:flex-end">Clear</button>' +
      "</div>" +
      '<div class="month-chips" id="ev-months"><button class="month-chip ' + (!state.events.month ? "active" : "") + '" data-action="ev-month" data-m="">All months</button>' +
        months.map(m => { const [y,mo] = m.split("-"); return '<button class="month-chip ' + (state.events.month === m ? "active" : "") + '" data-action="ev-month" data-m="' + m + '">' + MONTHS_S[Number(mo)-1] + " " + y + "</button>"; }).join("") +
      "</div>" +
      '<p class="result-count" id="ev-count" style="margin:1rem 0 .8rem"></p>' +
      '<div id="ev-upcoming"></div><div id="ev-past"></div>';
    bindEventsFilters();
    applyEventFilters();
  }
  function fieldHTML(id, label, type, val, extra) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" value="' + esc(val || "") + '" ' + (extra || "") + "></div>";
  }
  function fieldSel(id, label, opts, val, allLabel, raw) {
    const options = opts.map(o => {
      const pair = Array.isArray(o) ? o : [o, o];
      const selected = String(val || "") === String(pair[0]) ? " selected" : "";
      const text = pair[0] === "" && allLabel ? allLabel : pair[1];
      return '<option value="' + esc(pair[0]) + '"' + selected + ">" + esc(text) + "</option>";
    }).join("");
    return '<div class="field"><label for="' + id + '">' + label + '</label><select id="' + id + '">' + options + "</select></div>";
  }

  function applyEventFilters() {
    const f = state.events;
    const match = (ev) => {
      const v = venueById.get(ev.venueId);
      const hay = (ev.title + " " + ev.artist + " " + ev.category).toLowerCase();
      return (!f.q || hay.includes(f.q.toLowerCase())) &&
        (!f.category || ev.category === f.category) &&
        (!f.venueId || ev.venueId === f.venueId) &&
        (!f.region || (v && v.region === f.region)) &&
        (!f.status || ev.status === f.status) &&
        (!f.month || (ev.start.startsWith(f.month) || ev.end.startsWith(f.month) || (ev.start.slice(0,7) <= f.month && ev.end.slice(0,7) >= f.month)));
    };
    let list = EVENTS.filter(match);
    const up = list.filter(isUpcoming).sort((a,b) => a.start.localeCompare(b.start));
    const past = list.filter(isPast).sort((a,b) => b.start.localeCompare(a.start));
    $("#ev-count").textContent = list.length + " events (" + up.length + " upcoming, " + past.length + " completed in this snapshot)";
    $("#ev-upcoming").innerHTML = up.length
      ? '<div class="grid-events">' + up.map(eventCard).join("") + "</div>"
      : '<div class="empty-state">No upcoming events match those filters.</div>';
    $("#ev-past").innerHTML = past.length
      ? '<h3 style="margin:2rem 0 .9rem">Historical record</h3><div class="row-list">' + past.map(eventRow).join("") + "</div>"
      : "";
    $$("#ev-months .month-chip").forEach(c => c.classList.toggle("active", c.dataset.m === (f.month || "")));
  }
  function bindEventsFilters() {
    const bind = (id, key) => { const el = $(id); if (el) el.addEventListener("input", () => { state.events[key] = el.value; if (key !== "q") applyEventFilters(); else applyEventFilters(); }); };
    bind("#ev-q","q"); bind("#ev-category","category"); bind("#ev-venue","venueId"); bind("#ev-region","region"); bind("#ev-status","status");
  }

  /* ----- Venue detail ----- */
  function pageVenue(id) {
    const v = venueById.get(id);
    if (!v) { $("#app").innerHTML = '<div class="empty-state">Venue not found. <a href="#/venues">Back to directory</a></div>'; return; }
    const up = upcomingEvents(venueEvents(id));
    const past = pastEvents(venueEvents(id));
    const maxCap = Math.max(...VENUES.map(x => x.seated || x.standing || 0));
    const cap = v.standing || v.seated;
    const capPct = cap ? Math.max(2, Math.round(Math.sqrt(cap / maxCap) * 100)) : 0;
    const [lat, lng] = v.coords;

    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › <a href="#/venues">Venues</a> › ' + esc(v.name) + "</div>" +
      '<div class="detail-hero"><img class="bg" src="' + venueImg(v) + '" alt="">' +
      '<div class="detail-hero-in"><div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.8rem">' + regionPill(v) + '<span class="pill">' + esc(v.category) + "</span><span class=\"pill dim\">" + esc(v.indoor) + " · " + esc(v.city) + "</span></div>" +
      "<h1>" + esc(v.name) + "</h1>" +
      (v.aliases.length ? '<p class="muted small" style="margin:.5rem 0 0">Also listed as: ' + v.aliases.map(esc).join(" · ") + "</p>" : "") +
      "</div></div>" +

      '<div style="display:flex;gap:.6rem;flex-wrap:wrap;margin:1rem 0">' +
        '<button class="btn sm ' + (isSaved("venues", v.id) ? "primary" : "") + '" data-action="save-venue" data-id="' + v.id + '">♥ ' + (isSaved("venues", v.id) ? "Saved" : "Save venue") + "</button>" +
        '<button class="btn sm" data-action="compare-add" data-id="' + v.id + '">Add to compare</button>' +
        (v.website ? '<a class="btn sm ghost" href="' + esc(v.website) + '" target="_blank" rel="noopener">Official website ↗</a>' : "") +
        '<a class="btn sm ghost" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.name + " " + v.address) + '" target="_blank" rel="noopener">Directions ↗</a>' +
      "</div>" +

      '<div class="grid-2" style="align-items:start">' +
        "<div style=\"display:flex;flex-direction:column;gap:1.2rem\">" +
          '<div class="panel"><h3>About this venue</h3><p style="margin:0">' + esc(v.desc) + "</p>" +
          '<div class="kv-grid" style="margin-top:1rem">' +
            '<div class="kv"><b>' + (v.seated ? fmtNum(v.seated) : "—") + "</b><span>Seated capacity</span></div>" +
            '<div class="kv"><b>' + (v.standing ? fmtNum(v.standing) : "—") + "</b><span>Standing capacity</span></div>" +
            '<div class="kv"><b>' + up.length + "</b><span>Upcoming in directory</span></div>" +
            '<div class="kv"><b>' + (v.opened || "—") + "</b><span>Opened</span></div>" +
          "</div>" +
          (cap ? '<div style="margin-top:1rem"><span class="small muted">Capacity vs largest venue in directory (sqrt scale)</span><div class="capacity-bar"><i style="width:' + capPct + '%"></i></div><span class="tiny muted">Largest: TM Stadium Nasional — 85,500</span></div>' : "") +
          '<p class="small muted" style="margin:.9rem 0 0"><b style="color:var(--ink)">' + esc(v.capacityConfidence) + ".</b> " + esc(v.capacityNote) + "</p></div>" +

          '<div class="panel"><h3>Seating / floor plan <span class="pill dim" style="vertical-align:middle">Schematic</span></h3>' +
          '<div class="seat-plan">' + seatPlanSVG(v.planType, v.name) +
          '<div class="legend"><span><i style="background:#ffb000"></i>Stage</span><span><i style="background:#3a3a40"></i>Fixed / tiered seating</span><span><i style="background:#2b2b30"></i>Floor (per-show layout)</span><span><i style="background:#17452e"></i>Field / performance surface</span></div></div>' +
          '<p class="small muted" style="margin:.8rem 0 0"><b style="color:var(--ink)">Seating:</b> ' + esc(v.seatingConfig) + '<br><b style="color:var(--ink)">Stage:</b> ' + esc(v.stageConfig) + "</p>" +
          '<p class="tiny muted" style="margin:.5rem 0 0">Schematic only — always use the seating plan issued for your specific event by the official seller.</p></div>' +

          '<div class="panel"><h3>Facilities &amp; amenities</h3><div class="tag-list">' + v.facilities.map(f => '<span class="tag">' + esc(f) + "</span>").join("") + "</div>" +
          '<p class="small muted" style="margin:.9rem 0 0">' + esc(v.social) + "</p></div>" +
        "</div>" +

        "<div style=\"display:flex;flex-direction:column;gap:1.2rem\">" +
          '<div class="panel"><h3>Venue specifications</h3><table class="spec-table">' +
            specRow("Official name", v.name) +
            specRow("Also known as", v.aliases.join(", ") || "—") +
            specRow("Category", v.category) +
            specRow("Coverage", v.region + " — " + v.city) +
            specRow("Address", v.address) +
            specRow("GPS coordinates", lat.toFixed(4) + ", " + lng.toFixed(4)) +
            specRow("Operator", v.operator) +
            specRow("Indoor / outdoor", v.indoor) +
            specRow("Seated capacity", v.seated ? fmtNum(v.seated) : "Not published (TBC)") +
            specRow("Standing capacity", v.standing ? fmtNum(v.standing) : "Not published / n.a.") +
            specRow("Capacity confidence", v.capacityConfidence) +
            specRow("Last verified", fmtDate(v.lastVerified)) +
          "</table>" +
          '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem">' +
            (v.website ? '<a class="btn sm" href="' + esc(v.website) + '" target="_blank" rel="noopener">Official website ↗</a>' : "") +
            '<a class="btn sm ghost" href="' + esc(v.sourceUrl) + '" target="_blank" rel="noopener">Source record ↗</a>' +
          "</div></div>" +

          '<div class="panel"><h3>Location</h3><iframe class="map-frame" loading="lazy" title="Map for ' + esc(v.name) + '" src="https://maps.google.com/maps?q=' + lat + "," + lng + '&z=15&output=embed"></iframe></div>' +

          '<div class="panel"><h3>Getting there &amp; parking</h3>' +
          '<p style="margin-top:0"><b>Public transport:</b> ' + esc(v.transport) + "</p>" +
          '<div class="tag-list" style="margin:.6rem 0 1rem">' + v.stations.map(s => '<span class="tag">✦ ' + esc(s) + "</span>").join("") + "</div>" +
          '<p style="margin:0"><b>Parking:</b> ' + esc(v.parking) + "</p></div>" +
        "</div>" +
      "</div>" +

      '<section style="margin-top:2.2rem"><div class="section-head"><div><div class="eyebrow">At this venue</div><h2 style="margin-top:.35rem;font-size:1.7rem">Upcoming events</h2></div><a class="btn sm" href="#/events">Full calendar →</a></div>' +
      (up.length ? '<div class="grid-events">' + up.map(eventCard).join("") + "</div>" : '<div class="empty-state">No upcoming events listed for this venue in the current snapshot. Check the official calendar for new announcements.</div>') +
      "</section>" +

      (past.length ? '<section style="margin-top:2rem"><h3 style="margin-bottom:.9rem">Past event history</h3><div class="row-list">' + past.map(eventRow).join("") + "</div></section>" : "");
  }
  function specRow(k, val) { return "<tr><th>" + esc(k) + "</th><td>" + esc(val) + "</td></tr>"; }

  /* ----- Event detail ----- */
  function pageEvent(id) {
    const ev = eventById.get(id);
    if (!ev) { $("#app").innerHTML = '<div class="empty-state">Event not found. <a href="#/events">Back to events</a></div>'; return; }
    const v = venueById.get(ev.venueId);
    const related = EVENTS.filter(e => e.id !== ev.id && (e.venueId === ev.venueId || e.artist === ev.artist) && isUpcoming(e)).slice(0, 4);
    const d = parseD(ev.start);

    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › <a href="#/events">Events</a> › ' + esc(ev.artist) + "</div>" +
      '<div class="detail-hero"><img class="bg" src="' + eventImg(ev) + '" alt="">' +
      '<div class="detail-hero-in"><div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.8rem">' + statusPill(ev) +
      '<span class="pill accent">' + esc(ev.category) + "</span>" +
      (isUpcoming(ev) ? '<span class="pill">' + esc(countdown(ev)) + "</span>" : "") + "</div>" +
      "<h1>" + esc(ev.title) + "</h1>" +
      '<p class="muted" style="margin:.6rem 0 0;max-width:60ch">' + esc(ev.artist) + " · " + esc(fmtRange(ev)) + (ev.time && !ev.time.includes("TBC") ? " · " + esc(ev.time) : "") + (v ? " · " + esc(v.name) : "") + "</p>" +
      "</div></div>" +

      '<div class="grid-2" style="align-items:start;margin-top:1.4rem">' +
        "<div style=\"display:flex;flex-direction:column;gap:1.2rem\">" +
          '<div class="panel"><h3>About this event</h3><p style="margin:0">' + esc(ev.desc) + "</p>" +
          '<div class="kv-grid" style="margin-top:1rem">' +
            '<div class="kv"><b>' + d.getDate() + " " + MONTHS_S[d.getMonth()] + "</b><span>First date</span></div>" +
            '<div class="kv"><b>' + (ev.time && !ev.time.includes("TBC") ? esc(ev.time) : "TBC") + "</b><span>Show time</span></div>" +
            '<div class="kv"><b>' + (ev.priceFrom ? "RM" + fmtNum(ev.priceFrom) : "See seller") + "</b><span>Ticket price</span></div>" +
            '<div class="kv"><b>' + (v ? (v.seated ? fmtNum(v.seated) : "TBC") : "—") + "</b><span>Venue seats</span></div>" +
          "</div></div>" +
          '<div class="panel"><h3>Tickets — official sellers only</h3>' +
          '<p class="small muted" style="margin-top:0">' + esc(ev.priceNote) + ". Promoter: " + esc(ev.promoter) + ". Ticketing: " + esc(ev.ticketing) + ".</p>" +
          '<div style="display:flex;gap:.6rem;flex-wrap:wrap">' +
            '<a class="btn primary" href="' + esc(ev.ticketUrl) + '" target="_blank" rel="noopener">' + (ev.status === "Sold Out" ? "Check official seller ↗" : "Buy official tickets ↗") + "</a>" +
            '<a class="btn" href="' + esc(ev.announcementUrl) + '" target="_blank" rel="noopener">Official announcement ↗</a>' +
            '<button class="btn ghost ' + (isSaved("events", ev.id) ? "primary" : "") + '" data-action="save-event" data-id="' + ev.id + '">♥ ' + (isSaved("events", ev.id) ? "Saved" : "Save event") + "</button>" +
          "</div>" +
          (ev.status === "Sold Out" ? '<p class="notice" style="margin-top:1rem"><b>Listed as sold out</b> at the ' + fmtDate(SNAPSHOT_DATE) + " snapshot. Beware unverified resale premiums — only the official seller can confirm returns.</p>" : "") +
          '<p class="tiny muted">Added ' + fmtDate(ev.added) + " · Last verified " + fmtDate(ev.lastVerified) + ' · Source: <a href="' + esc(ev.sourceUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">official listing ↗</a></p></div>' +
          '<div class="panel"><h3>Seating plan (schematic)</h3><div class="seat-plan">' + seatPlanSVG(v ? v.planType : "arena", v ? v.name : ev.title) + "</div>" +
          '<p class="tiny muted" style="margin:.6rem 0 0">Schematic by venue type — the official seating plan for this event is issued by the seller.</p></div>' +
        "</div>" +
        "<div style=\"display:flex;flex-direction:column;gap:1.2rem\">" +
          '<div class="panel"><h3>Event details</h3><table class="spec-table">' +
            specRow("Event", ev.title) + specRow("Artist / performer", ev.artist) + specRow("Category", ev.category) +
            specRow("Date", fmtRange(ev)) + specRow("Show time", ev.time) +
            specRow("Venue", v ? v.name + " — " + v.city : ev.venueId) + specRow("Promoter / organiser", ev.promoter) +
            specRow("Ticketing platform", ev.ticketing) + specRow("Ticket prices", ev.priceFrom ? "From RM" + fmtNum(ev.priceFrom) : ev.priceNote) +
            specRow("Sales status", ev.status) + specRow("Last verified", fmtDate(ev.lastVerified)) +
          "</table></div>" +
          (v ? '<div class="panel"><h3>Venue &amp; getting there</h3>' +
            '<p style="margin-top:0"><a href="#/venue/' + v.id + '" style="font-weight:800;text-decoration:underline;text-underline-offset:3px">' + esc(v.name) + "</a> — " + esc(v.city) + "</p>" +
            '<p class="small muted">' + esc(v.address) + "</p>" +
            '<p class="small"><b>Transport:</b> ' + esc(v.transport) + "</p>" +
            '<div class="tag-list" style="margin:.6rem 0 1rem">' + v.stations.map(s => '<span class="tag">✦ ' + esc(s) + "</span>").join("") + "</div>" +
            '<p class="small muted" style="margin:0"><b style="color:var(--ink)">Parking:</b> ' + esc(v.parking) + "</p>" +
            '<a class="btn sm" href="#/venue/' + v.id + '" style="margin-top:1rem">Full venue page →</a></div>' : "") +
        "</div>" +
      "</div>" +

      (related.length ? '<section style="margin-top:2.2rem"><h3 style="margin-bottom:.9rem">More from ' + esc(v ? v.name : "this artist") + '</h3><div class="grid-events">' + related.map(eventCard).join("") + "</div></section>" : "");
  }

  /* ----- Calendar ----- */
  function pageCalendar() {
    if (!state.cal) { const base = parseD("2026-12-01"); state.cal = { y: base.getFullYear(), m: base.getMonth(), selected: "2026-12-12" }; }
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Calendar</div>' +
      '<div class="section-head"><div><div class="eyebrow">Monthly calendar</div><h2 style="margin-top:.35rem">Gig calendar</h2><p>Colour dots: <span style="color:var(--accent)">●</span> on sale &nbsp; <span style="color:var(--rose)">●</span> sold out &nbsp; <span style="color:var(--faint)">●</span> completed. Pick a day to see its shows.</p></div></div>' +
      '<div class="cal-layout"><div class="panel" id="cal-panel"></div><div id="cal-side"></div></div>';
    renderCalendar();
  }
  function renderCalendar() {
    const { y, m } = state.cal;
    const first = new Date(y, m, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    let cells = "";
    for (let i = 0; i < startOffset; i++) cells += '<div class="cal-day empty"></div>';
    for (let dnum = 1; dnum <= daysInMonth; dnum++) {
      const iso = y + "-" + String(m + 1).padStart(2, "0") + "-" + String(dnum).padStart(2, "0");
      const evs = eventsOn(iso);
      const dots = evs.slice(0, 3).map(ev => '<i class="' + (ev.status === "Sold Out" ? "soldout" : isPast(ev) ? "done" : "") + '"></i>').join("");
      const today = iso === SNAPSHOT_DATE;
      const sel = iso === state.cal.selected;
      cells += '<button class="cal-day ' + (today ? "today" : "") + (sel ? " selected" : "") + '" data-action="cal-day" data-d="' + iso + '" aria-label="' + iso + (evs.length ? ", " + evs.length + " events" : "") + '"><span class="d">' + dnum + "</span>" +
        (evs.length ? '<span class="dots">' + dots + '</span><span class="cal-count">' + evs.length + (evs.length > 1 ? " shows" : " show") + "</span>" : "") + "</button>";
    }
    $("#cal-panel").innerHTML =
      '<div class="cal-head"><button class="btn sm ghost" data-action="cal-prev" aria-label="Previous month">← Prev</button>' +
      "<h3>" + MONTHS[m] + " " + y + "</h3>" +
      '<button class="btn sm ghost" data-action="cal-next" aria-label="Next month">Next →</button></div>' +
      '<div class="cal-grid">' + DOW.map(d => '<div class="cal-dow">' + d + "</div>").join("") + cells + "</div>" +
      '<p class="tiny muted" style="margin-top:.9rem">Snapshot date ' + fmtDate(SNAPSHOT_DATE) + " is ringed in gold. Tip: use ← → via the Prev/Next buttons to walk Dec 2026 → May 2027.</p>";
    renderCalSide();
  }
  function renderCalSide() {
    const iso = state.cal.selected;
    const evs = eventsOn(iso).sort((a,b) => a.start.localeCompare(b.start));
    const d = parseD(iso);
    const upcomingList = upcomingEvents().slice(0, 5);
    $("#cal-side").innerHTML =
      '<div class="panel"><h3>' + DOW[(d.getDay() + 6) % 7] + " " + d.getDate() + " " + MONTHS_S[d.getMonth()] + " " + d.getFullYear() + "</h3>" +
      (evs.length ? '<div class="row-list">' + evs.map(eventRow).join("") + "</div>" : '<p class="muted small" style="margin:0">No events listed on this day in the snapshot. Pick a dotted day — 12 Dec 2026 is stacked.</p>') +
      "</div>" +
      '<div class="panel" style="margin-top:1rem"><h3>Next up after ' + fmtDate(SNAPSHOT_DATE) + '</h3><div class="row-list">' + upcomingList.map(eventRow).join("") + "</div>" +
      '<a class="btn sm" href="#/events" style="margin-top:.9rem">Full event list →</a></div>';
  }

  /* ----- Compare ----- */
  function venueState(v) {
    if (v.region === "Penang") return "Penang";
    if (v.city.indexOf("Kuala Lumpur") === 0) return "Kuala Lumpur";
    if (v.city === "Putrajaya") return "Putrajaya";
    if (v.city.indexOf("Genting") === 0) return "Pahang";
    return "Selangor";
  }
  const COMPARE_STATES = ["Kuala Lumpur", "Selangor", "Putrajaya", "Pahang", "Penang"];
  function venuesInStateFor(slot) {
    const s = state.compareStates[slot];
    return s ? VENUES.filter(v => venueState(v) === s) : VENUES;
  }
  function cmpStateOptions(slot) {
    return '<option value=""' + (!state.compareStates[slot] ? " selected" : "") + ">All states (" + VENUES.length + ")</option>" +
      COMPARE_STATES.map(s => { const n = VENUES.filter(v => venueState(v) === s).length; return '<option value="' + s + '"' + (state.compareStates[slot] === s ? " selected" : "") + ">" + s + " (" + n + ")</option>"; }).join("");
  }
  function cmpOptions(slot, selId) {
    const emptyOpt = slot === 2 ? '<option value=""' + (!selId ? " selected" : "") + ">— Empty (compare 2 only) —</option>" : "";
    return emptyOpt + venuesInStateFor(slot).map(v => '<option value="' + v.id + '"' + (selId === v.id ? " selected" : "") + ">" + esc(v.name) + " — " + esc(v.city) + "</option>").join("");
  }
  function refreshCompareSelectors() {
    [0, 1, 2].forEach(i => {
      const list = venuesInStateFor(i);
      const slot3Empty = i === 2 && state.compare[i] === "";
      if (!slot3Empty && !list.some(v => v.id === state.compare[i])) {
        const used = new Set(state.compare.filter((_, j) => j !== i));
        const pick = list.find(v => !used.has(v.id)) || list[0];
        state.compare[i] = pick ? pick.id : "";
      }
      const el = $("#cmp-" + i);
      if (el) el.innerHTML = cmpOptions(i, state.compare[i]);
    });
    const hint = $("#cmp-state-hint");
    if (hint) hint.textContent = state.compareStates.map((s, i) => {
      if (i === 2 && !state.compare[i]) return "Venue 3: Empty";
      return "Venue " + (i + 1) + ": " + (s ? s + " (" + venuesInStateFor(i).length + ")" : "All states (" + VENUES.length + ")");
    }).join("  ·  ") + " — one state + venue per row; Venue 3 can be left empty to compare just two.";
  }
  function pageCompare() {
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Compare venues</div>' +
      '<div class="section-head"><div><div class="eyebrow">Compare venues</div><h2 style="margin-top:.35rem">Which room fits your night?</h2><p>Capacity, type, location, transport and upcoming-show counts side by side. Each row has its <b style="color:var(--ink)">own State / location + Venue</b> pair — the venue list on each row only shows its state, so you can compare across states (e.g. Penang vs Kuala Lumpur vs Selangor) or keep one state for all rows. Venue 3 is optional: leave it Empty to compare just two venues. Capacities marked TBC are not published by the operator — we would rather show TBC than invent a number.</p></div></div>' +
      '<div class="panel">' +
        [0,1,2].map(i =>
          '<div class="cmp-row">' +
          '<div class="field cmp-state"><label for="cmp-state-' + i + '">Venue ' + (i + 1) + ' — State / location</label><select id="cmp-state-' + i + '">' + cmpStateOptions(i) + "</select></div>" +
          '<div class="field cmp-venue"><label for="cmp-' + i + '">Venue ' + (i + 1) + (i === 2 ? " (optional)" : "") + '</label><select id="cmp-' + i + '">' + cmpOptions(i, state.compare[i]) + "</select></div>" +
          "</div>"
        ).join("") +
        '<div style="display:flex;justify-content:flex-end"><button class="btn sm ghost" data-action="compare-clear">Reset</button></div>' +
      "</div>" +
      '<p id="cmp-state-hint" class="result-count" style="margin:.7rem 0 0"></p>' +
      '<div id="compare-out" style="margin-top:1rem"></div>';
    refreshCompareSelectors();
    [0,1,2].forEach(i => {
      const st = $("#cmp-state-" + i);
      if (st) st.addEventListener("change", () => { state.compareStates[i] = st.value; refreshCompareSelectors(); renderCompare(); });
      const el = $("#cmp-" + i);
      if (el) el.addEventListener("change", () => { state.compare[i] = el.value; refreshCompareSelectors(); renderCompare(); });
    });
    renderCompare();
  }
  function renderCompare() {
    const vs = state.compare.map(id => venueById.get(id)).filter(Boolean);
    const maxCap = Math.max(...vs.map(v => Math.max(v.seated || 0, v.standing || 0), 1));
    const bestSeated = Math.max(...vs.map(v => v.seated || 0));
    const rows = [
      ["Category", v => v.category],
      ["Venue image", v => '<img loading="lazy" src="' + venueImg(v) + '" alt="" style="width:180px;height:100px;object-fit:cover;border-radius:10px">'],
      ["State / location", v => esc(venueState(v)) + " · " + esc(v.region) + "<br><span class=\"muted small\">" + esc(v.city) + "</span>"],
      ["Indoor / outdoor", v => esc(v.indoor)],
      ["Seated capacity", v => v.seated ? fmtNum(v.seated) : "TBC", v => v.seated === bestSeated && bestSeated > 0],
      ["Standing capacity", v => v.standing ? fmtNum(v.standing) : "—"],
      ["Capacity confidence", v => esc(v.capacityConfidence)],
      ["Opened", v => v.opened || "—"],
      ["Upcoming in directory", v => upcomingEvents(venueEvents(v.id)).length + " events"],
      ["Operator", v => esc(v.operator)],
      ["Nearest stations", v => v.stations.map(esc).join("<br>")],
      ["Parking", v => esc(v.parking)],
      ["Official website", v => v.website ? '<a href="' + esc(v.website) + '" target="_blank" rel="noopener" style="text-decoration:underline">Visit ↗</a>' : "—"]
    ];
    const table = '<div class="panel" style="overflow-x:auto"><table class="compare-table"><thead><tr><th></th>' +
      vs.map(v => '<td><a href="#/venue/' + v.id + '" style="font-weight:900;font-size:1.05rem">' + esc(v.name) + "</a></td>").join("") +
      '</tr></thead><tbody>' +
      rows.map(([label, fn, isBest]) => "<tr><th>" + esc(label) + "</th>" + vs.map(v => '<td class="' + ((isBest && isBest(v)) ? "best" : "") + '">' + fn(v) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></div>";
    const bars = '<div class="panel" style="margin-top:1rem"><h3>Capacity at a glance <span class="muted small">(sqrt scale — small rooms stay visible)</span></h3>' +
      vs.map(v => { const c = Math.max(v.seated || 0, v.standing || 0); const pct = c ? Math.max(2, Math.round(Math.sqrt(c / maxCap) * 100)) : 0;
        return '<div style="margin:.7rem 0"><div style="display:flex;justify-content:space-between;gap:1rem" class="small"><span><a href="#/venue/' + v.id + '">' + esc(v.name) + '</a></span><b>' + esc(capLabel(v)) + '</b></div><div class="capacity-bar"><i style="width:' + pct + '%"></i></div></div>'; }).join("") +
      '<p class="tiny muted">TBC = operator has not published a single capacity (multi-hall venues). Check the official space planner per layout.</p></div>';
    $("#compare-out").innerHTML = table + bars;
  }

  /* ----- Shortlist ----- */
  function pageShortlist() {
    const vs = shortlist.venues.map(id => venueById.get(id)).filter(Boolean);
    const es = shortlist.events.map(id => eventById.get(id)).filter(Boolean);
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Shortlist</div>' +
      '<div class="section-head"><div><div class="eyebrow">Your shortlist</div><h2 style="margin-top:.35rem">Saved for later</h2><p>Stored only in this browser. Tap ♥ on any card to add or remove.</p></div></div>' +
      "<h3 style=\"margin-bottom:.9rem\">Venues (" + vs.length + ")</h3>" +
      (vs.length ? '<div class="grid-venues">' + vs.map(venueCard).join("") + "</div>" : '<div class="empty-state">No venues saved yet — browse the <a href="#/venues" style="text-decoration:underline">directory</a>.</div>') +
      "<h3 style=\"margin:2rem 0 .9rem\">Events (" + es.length + ")</h3>" +
      (es.length ? '<div class="grid-events">' + es.map(eventCard).join("") + "</div>" : '<div class="empty-state">No events saved yet — browse <a href="#/events" style="text-decoration:underline">upcoming concerts</a>.</div>');
  }

  /* ----- About / data ----- */
  function pageAbout() {
    const artists = [...new Set(EVENTS.map(e => e.artist))];
    const aliasCount = VENUES.reduce((n, v) => n + v.aliases.length, 0);
    $("#app").innerHTML =
      '<div class="breadcrumb"><a href="#/">Home</a> › Data &amp; sources</div>' +
      '<div class="section-head"><div><div class="eyebrow">Data management</div><h2 style="margin-top:.35rem">How this directory stays honest</h2></div></div>' +
      '<div class="grid-2" style="align-items:start">' +
        '<div style="display:flex;flex-direction:column;gap:1.2rem">' +
          '<div class="panel"><h3>Accuracy rules</h3><ul style="margin:0;padding-left:1.1rem" class="small muted">' +
          "<li>Official venue, promoter and ticketing sources come first; every record stores its <b style=\"color:var(--ink)\">source URL</b> and <b style=\"color:var(--ink)\">last-verified date</b>.</li>" +
          "<li>Capacities are labelled <b style=\"color:var(--ink)\">Operator-published</b>, <b style=\"color:var(--ink)\">Venue-published</b>, <b style=\"color:var(--ink)\">Estimated — verify</b>, or <b style=\"color:var(--ink)\">TBC</b> when the operator publishes none. TBC beats an invented number.</li>" +
          "<li>Ticket prices appear only where a seller/listing published them; otherwise the card says “See official seller”.</li>" +
          "<li>Completed, postponed and rescheduled shows stay in the historical record (e.g. Blue’s move from Feb 2026 → Jan 2027 is noted on its page).</li>" +
          "<li>Venue renames are tracked as <b style=\"color:var(--ink)\">aliases</b> — Axiata Arena → Unifi Arena, Bukit Jalil National Stadium → TM Stadium Nasional — so old posters still resolve.</li>" +
          "<li>This seed snapshot was verified on <b style=\"color:var(--ink)\">10–11 Dec 2026</b>. Upcoming/completed is judged against that date.</li></ul></div>" +
          '<div class="panel"><h3>Collections in this build</h3><table class="spec-table">' +
          specRow("Venues", VENUES.length + " records") +
          specRow("Events", EVENTS.length + " records (" + upcomingEvents().length + " upcoming at snapshot)") +
          specRow("Artists", artists.length + " distinct artists in current listings") +
          specRow("Organisers / promoters", ORGANISERS.length + " tracked") +
          specRow("Ticketing platforms", TICKETING_PLATFORMS.length + " tracked") +
          specRow("Venue aliases", aliasCount + " alternate / former names") +
          "</table><p class=\"small muted\">Data lives in <code>assets/data.js</code> as structured collections (VENUES, EVENTS, ORGANISERS, TICKETING_PLATFORMS) ready for manual entry or a future automated collector. See README.md.</p></div>" +
        "</div>" +
        "<div style=\"display:flex;flex-direction:column;gap:1.2rem\">" +
          '<div class="panel"><h3>Coverage</h3><p class="small" style="margin-top:0"><span class="pill accent">Kuala Lumpur</span> primary coverage &nbsp; <span class="pill">Greater Klang Valley</span> extended: Petaling Jaya, Shah Alam, Subang Jaya, Serdang, Genting Highlands, Putrajaya. &nbsp; <span class="pill teal">Penang</span> northern coverage: George Town, Bayan Lepas, Gelugor, Butterworth, Batu Kawan.</p><p class="small muted">Venue type filters use the seven directory categories: National Stadiums · Indoor Arenas · Concert Halls · Multipurpose Event Halls · Exhibition &amp; Convention Centres · Outdoor Event Grounds · Performing Arts Centres.</p></div>' +
          '<div class="panel"><h3>Ticketing platforms we link to</h3><div class="tag-list">' + TICKETING_PLATFORMS.map(t => '<a class="tag" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + esc(t.name) + " ↗</a>").join("") + "</div></div>" +
          '<div class="panel"><h3>Promoters &amp; official sources</h3><ul class="small muted" style="margin:0;padding-left:1.1rem">' +
          ORGANISERS.map(o => "<li><a href=\"" + esc(o.url) + "\" target=\"_blank\" rel=\"noopener\" style=\"text-decoration:underline\">" + esc(o.name) + "</a> — " + esc(o.note) + "</li>").join("") +
          "</ul><p class=\"tiny muted\">Per-venue and per-event source URLs are on each detail page.</p></div>" +
          '<div class="notice"><b>Buy safe:</b> only purchase from the official seller linked on the event page. For sold-out stadium shows, resale premiums spike — the directory never links to unverified resale.</div>' +
        "</div>" +
      "</div>";
  }

  /* ---------- routing ---------- */
  function parseRoute() {
    const h = (location.hash || "#/").replace(/^#\/?/, "");
    const parts = h.split("/").filter(Boolean);
    if (parts.length === 0 || parts[0] === "home") return { page: "home" };
    if (parts[0] === "venues") return { page: "venues" };
    if (parts[0] === "venue") return { page: "venue", id: parts[1] };
    if (parts[0] === "events") return { page: "events" };
    if (parts[0] === "event") return { page: "event", id: parts[1] };
    if (parts[0] === "calendar") return { page: "calendar" };
    if (parts[0] === "compare") return { page: "compare" };
    if (parts[0] === "shortlist") return { page: "shortlist" };
    if (parts[0] === "about") return { page: "about" };
    return { page: "home" };
  }
  function render() {
    const r = parseRoute();
    const navMap = { home: "home", venues: "venues", venue: "venues", events: "events", event: "events", calendar: "calendar", compare: "compare", shortlist: "shortlist", about: "about" };
    $$("#main-nav a").forEach(a => a.classList.toggle("active", a.dataset.route === navMap[r.page]));
    if (r.page === "home") pageHome();
    else if (r.page === "venues") pageVenues();
    else if (r.page === "venue") pageVenue(r.id);
    else if (r.page === "events") pageEvents();
    else if (r.page === "event") pageEvent(r.id);
    else if (r.page === "calendar") pageCalendar();
    else if (r.page === "compare") pageCompare();
    else if (r.page === "shortlist") pageShortlist();
    else if (r.page === "about") pageAbout();
    window.scrollTo({ top: 0 });
  }

  /* venue filter bar (built here because pageVenues shares it) */
  function bindFilters(kind, apply) {
    const root = $("#app");
    const map = { q: "#vf-q", category: "#vf-category", region: "#vf-region", city: "#vf-city", indoor: "#vf-indoor", sort: "#vf-sort" };
    Object.keys(map).forEach(key => {
      const el = $(map[key], root);
      if (!el) return;
      el.addEventListener(el.tagName === "INPUT" ? "input" : "change", () => { state.venues[key] = el.value; apply(); });
    });
  }

  /* ---------- global interactions ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    if (a === "save-venue") { toggleSave("venues", id); render(); }
    else if (a === "save-event") { toggleSave("events", id); render(); }
    else if (a === "compare-add") {
      const cv = venueById.get(id);
      if (cv) state.compareStates[2] = venueState(cv);
      if (!state.compare.includes(id)) { state.compare = [state.compare[0], state.compare[1], id]; }
      toast("Added to Compare — slot 3"); location.hash = "#/compare";
    }
    else if (a === "compare-clear") { state.compare = ["tm-stadium-nasional", "unifi-arena", "zepp-kl"]; state.compareStates = ["", "", ""]; render(); }
    else if (a === "quick-search") { state.events.q = el.dataset.q; location.hash = "#/events"; setTimeout(render, 0); }
    else if (a === "clear-ev-filters") { state.events = { q: "", category: "", venueId: "", region: "", status: "", month: "" }; render(); }
    else if (a === "ev-month") { state.events.month = el.dataset.m; applyEventFilters(); }
    else if (a === "cal-prev") { state.cal.m--; if (state.cal.m < 0) { state.cal.m = 11; state.cal.y--; } renderCalendar(); }
    else if (a === "cal-next") { state.cal.m++; if (state.cal.m > 11) { state.cal.m = 0; state.cal.y++; } renderCalendar(); }
    else if (a === "cal-day") { state.cal.selected = el.dataset.d; renderCalendar(); }
  });

  /* global search */
  const gs = $("#global-search"), sr = $("#search-results");
  function runSearch(q) {
    q = (q || "").trim().toLowerCase();
    if (!q) { sr.classList.remove("open"); sr.innerHTML = ""; return; }
    const evHits = EVENTS.filter(ev => (ev.title + " " + ev.artist).toLowerCase().includes(q)).slice(0, 4);
    const vHits = VENUES.filter(v => (v.name + " " + v.aliases.join(" ") + " " + v.city).toLowerCase().includes(q)).slice(0, 4);
    if (!evHits.length && !vHits.length) { sr.innerHTML = '<div style="padding:.8rem 1rem" class="small muted">No matches — try “BTS”, “Unifi” or “Genting”.</div>'; }
    else {
      sr.innerHTML =
        evHits.map(ev => { const v = venueById.get(ev.venueId); return '<a href="#/event/' + ev.id + '"><span class="sr-kind">Event · ' + esc(ev.category) + '</span><br>' + esc(ev.artist) + '<br><span class="sr-sub">' + esc(fmtRange(ev)) + (v ? " · " + esc(v.name) : "") + "</span></a>"; }).join("") +
        vHits.map(v => '<a href="#/venue/' + v.id + '"><span class="sr-kind">Venue · ' + esc(v.category) + "</span><br>" + esc(v.name) + '<br><span class="sr-sub">' + esc(v.city) + " · " + esc(capLabel(v)) + "</span></a>").join("");
    }
    sr.classList.add("open");
  }
  if (gs) {
    gs.addEventListener("input", () => runSearch(gs.value));
    gs.addEventListener("focus", () => runSearch(gs.value));
    gs.addEventListener("keydown", (e) => { if (e.key === "Enter" && gs.value.trim()) { state.events.q = gs.value.trim(); sr.classList.remove("open"); location.hash = "#/events"; } });
    document.addEventListener("click", (e) => { if (!e.target.closest(".header-search")) sr.classList.remove("open"); });
  }

  window.addEventListener("hashchange", render);
  updateSlCount();
  render();
})();
