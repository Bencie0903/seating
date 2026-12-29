"use strict";
/* Seating chart. The chart stays in this browser (localStorage) or in a file you save.
   No guest names are in this code. With a passcode, it can read guest names from the RSVP sheet. */
const SHEET_URL = "https://script.google.com/macros/s/AKfycbxjsQjhftpMJwANYTlIJ2OrgncGgdx069s5JIonIotg1ZVqRms5I2oqgjyHXsCtqpdRPQ/exec", CODE_KEY = "gb_seating_code", SHOW_GROUP = "Group 1"; /* only this group from the sheet is shown */
const KEY = "gb_seating_v1", MAX = 24;
/* The room, 20 pixels to a foot, with Atlantic Avenue on the left.
   Outlines: NYC lot and building records for 409 and 411 Atlantic Avenue. Which room sits where is
   worked out from Bacchus's brochure, their emails and photos, so inside walls are approximate. */
const PAD = 26, W = 2114 + PAD * 2, H = 836 + PAD * 2;
const ROOMS = [
  { name: "Bistro", x: 0, y: 0, w: 1100, h: 324 },
  { name: "Wine bar", x: 0, y: 324, w: 960, h: 512 },
  { name: "Dining room", x: 960, y: 324, w: 580, h: 512 },
  { name: "First garden", size: "about 16 × 35 ft", x: 1100, y: 0, w: 700, h: 324, garden: true },
  { name: "Second garden, covered", size: "about 25 × 28 ft", x: 1540, y: 324, w: 574, h: 512, garden: true },
];
/* Table spots, in table order. First garden: Tables 1 and 3 along the wall, 2 opposite, 4 across the back fence beside the tree,
   as in photos of a past dinner there. Second garden: rows running the other way, marked "tall". Extra tables go indoors.
   joined puts tables end to end, so two tables of 10 read as one of 20. */
const INDOORS = [[1110, 480], [1110, 690], [1390, 480], [1390, 690], [150, 162], [390, 162], [630, 162], [870, 162]];
const longSpots = (n, joined) => {
  const [x1, x3, up, down] = joined ? [1290, 1490, 485, 685] : [1270, 1510, 462, 708];
  const rows = n > 8 ? [1636, 1827, 2018] : [1690, 1964];
  return [[x1, 80], [x1, 244], [x3, 80], [1711, 120, "tall"], ...rows.flatMap(x => [[x, up, "tall"], [x, down, "tall"]]), ...INDOORS];
};
const SPOTS = {
  round: [[1230, 168], [1685, 468], [1474, 132], [1685, 710], [1955, 468], [1955, 710], [1110, 468], [1110, 710], [1395, 468], [1395, 710], [160, 168], [440, 168], [720, 168]],
};
const SWEET = [1714, 162]; /* against the far wall of the first garden, facing the tables */
const turned = a => ((Math.round(a) % 360) + 360) % 360; /* whole degrees, 0 to 359, clockwise */
const isHead = t => t.shape === "head" || t.shape === "sweet";
const COLORS = ["#c98a94", "#8fa08a", "#c7a46b", "#8f86a8", "#7f9fb0", "#b0796a", "#a9a35f"];
const $ = s => document.querySelector(s);
const uid = p => p + Math.random().toString(36).slice(2, 9);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "data") Object.assign(n.dataset, v);
    else if (k === "style") for (const [a, b] of Object.entries(v)) n.style.setProperty(a, b);
    else if (k in n) n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.filter(x => x != null)); return n;
};

/* ---------- data ---------- */
function starter() {
  const g = ["Grace", "Bennett"].map(name => ({ id: uid("g"), name, party: "couple", group: "", maybe: false, note: "" }));
  const tables = [];
  for (let i = 0; i < 8; i++) tables.push({ id: uid("t"), name: "Table " + (i + 1), shape: "long", x: 0, y: 0, seats: Array(10).fill(null) });
  tables[2].seats.splice(2, 2, g[1].id, g[0].id); /* Table 3, backs to the wall */
  arrange(tables, "joined");
  return { v: 5, guests: g, tables };
}
/* Puts tables in the gardens first, then indoors. Guests keep their seats. */
function arrange(tables, plan) {
  const shape = plan === "round" ? "round" : "long";
  let i = 0; const spots = SPOTS[plan] || longSpots(tables.filter(t => !isHead(t)).length, plan === "joined");
  for (const t of tables) {
    if (isHead(t)) { t.shape = "sweet"; t.rot = 0; t.x = SWEET[0] + PAD; t.y = SWEET[1] + PAD; continue; }
    const p = spots[i] || [200 + (i - spots.length) * 45, 600]; i++;
    t.shape = p[2] || shape; t.rot = 0; t.x = p[0] + PAD; t.y = p[1] + PAD;
  }
}
/* Accept only the fields we know, so a damaged file can't break the page. */
function clean(d) {
  if (!d || !Array.isArray(d.guests) || !Array.isArray(d.tables)) throw new Error("not a seating file");
  const str = (x, n) => String(x ?? "").slice(0, n), num = (x, a, b, f) => Number.isFinite(+x) ? Math.min(b, Math.max(a, +x)) : f;
  const ids = new Set(), used = new Set(), tids = new Set();
  const guests = d.guests.filter(g => g && g.id && str(g.name, 60).trim() && !ids.has(String(g.id)) && ids.add(String(g.id)))
    .map(g => ({ id: String(g.id), name: str(g.name, 60).trim(), party: str(g.party, 40), group: str(g.group, 40), maybe: !!g.maybe, note: str(g.note, 300),
      ...(g.sid && { sid: str(g.sid, 40), src: str(g.src, 60) }), ...(g.rsvp && { rsvp: str(g.rsvp, 3) }) }));
  const tables = d.tables.filter(t => t && Array.isArray(t.seats)).map(t => {
    let id = String(t.id || uid("t")); if (tids.has(id)) id = uid("t"); tids.add(id);
    return { id, name: str(t.name, 40) || "Table", shape: ["round", "long", "tall", "head", "sweet"].includes(t.shape) ? t.shape : "round",
      x: num(t.x, 0, W, W / 2), y: num(t.y, 0, H, H / 2), rot: turned(num(t.rot, -3600, 3600, 0)),
      seats: t.seats.slice(0, MAX).map(s => s != null && ids.has(String(s)) && !used.has(String(s)) ? (used.add(String(s)), String(s)) : null) };
  });
  if (!(d.v >= 4)) { /* older charts had a table just for the couple. They now sit at Table 3, backs to the wall. */
    const host = tables.filter(t => !isHead(t))[2];
    if (host) for (const h of tables.filter(t => isHead(t) && t.seats.length < 3)) {
      const free = i => i < host.seats.length && !host.seats[i], pair = [2, ...host.seats.keys()].find(i => free(i) && free(i + 1)) ?? 0;
      h.seats.filter(Boolean).reverse().forEach(id => {
        const i = [pair, pair + 1, ...host.seats.keys()].find(free);
        if (i != null) { host.seats[i] = id; h.seats[h.seats.indexOf(id)] = null; }
      });
      if (!h.seats.some(Boolean)) tables.splice(tables.indexOf(h), 1);
    }
  }
  if (d.v !== 5) { /* 80 seats: empty tables past the eighth are dropped */
    for (let i = tables.length; i-- > 3 && tables.filter(t => !isHead(t)).length > 8;) if (!isHead(tables[i]) && !tables[i].seats.some(Boolean)) tables.splice(i, 1);
    arrange(tables, tables.some(t => t.shape === "round") ? "round" : "joined");
  }
  return { v: 5, guests, tables };
}
let S, past = [], future = [], picked = null, zoom = "gardens", place = "gardens", dragged = false, hintTimer;
const load = () => { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return null; } };
S = load() || starter();
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { hint("This browser isn't keeping your changes. Use Save file before you close the page."); }
}
function change(fn) { past.push(JSON.stringify(S)); if (past.length > 100) past.shift(); future = []; fn(); persist(); render(); }
function step(from, to) { if (!from.length) return; to.push(JSON.stringify(S)); S = JSON.parse(from.pop()); picked = null; persist(); render(); }
const guest = id => S.guests.find(g => g.id === id), table = id => S.tables.find(t => t.id === id);
function where(id) { for (const t of S.tables) { const i = t.seats.indexOf(id); if (i > -1) return { t, i }; } return null; }
function unseat(id) { const w = where(id); if (w) w.t.seats[w.i] = null; }
const color = g => { const gs = [...new Set(S.guests.map(x => x.group).filter(Boolean))].sort(); return g.group ? COLORS[gs.indexOf(g.group) % COLORS.length] : "#cfc7bf"; };
const first = n => n.replace(/\s*\(.*\)/, "").split(/\s+/)[0];
/* First name only, plus an initial when two guests share it. */
const short = g => { const n = g.name.replace(/\s*\(.*\)/, "").split(/\s+/), f = n[0]; return n.length > 1 && !/['’]s$/.test(f) && S.guests.some(x => x !== g && first(x.name) === f) ? `${f} ${n[n.length - 1][0]}` : /['’]s$/.test(f) ? n.join(" ") : f; };

/* ---------- phones ---------- */
/* Phones show one view at a time. Same sizes as the phone rules in styles.css. */
const PHONE = matchMedia("(max-width:760px),(max-width:960px) and (max-height:500px)"), phone = () => PHONE.matches;
let seatView = "floor", fromGuests = false, arranging = false, stopDrag = null;
const now = () => document.body.classList.contains("is-guests") && phone() ? "guests" : document.body.classList.contains("is-list") ? "list" : "floor";
const far = () => phone() && scale() < .85;

/* ---------- seating moves ---------- */
function seatAt(id, tid, i) {
  const from = where(id), t = table(tid), other = t.seats[i];
  if (other === id) return;
  change(() => { if (from) from.t.seats[from.i] = other; t.seats[i] = id; });
  if (!other && phone()) seatedHint(`${guest(id).name} is at ${t.name}.`);
  if (other) hint(from ? `Swapped ${guest(id).name} and ${guest(other).name}.` : `${guest(other).name} is back in Not seated.`);
}
/* Dropped on the table itself: next open seats, bringing an unseated partner along. */
function seatAtTable(id, tid) {
  const t = table(tid), g = guest(id), from = where(id);
  if (from && from.t === t) return;
  const partners = from || !g.party ? [] : S.guests.filter(x => x.id !== id && x.party === g.party && !where(x.id));
  const free = t.seats.map((s, i) => s ? -1 : i).filter(i => i > -1);
  if (!free.length) return hint(`${t.name} is full. Add a seat or pick another table.`);
  const group = [g, ...partners].slice(0, free.length);
  let start = 0;
  for (let k = 0; k + group.length <= free.length; k++) if (free[k + group.length - 1] - free[k] === group.length - 1) { start = k; break; }
  change(() => { unseat(id); group.forEach((x, k) => t.seats[free[start + k]] = x.id); });
  const left = partners.length + 1 - group.length;
  seatedHint(`${group.map(x => x.name).join(" and ")} seated at ${t.name}.` + (left ? " There wasn't room for everyone in their party." : ""));
}
function pick(id) {
  picked = picked === id ? null : id;
  if (picked && phone()) { /* go to the tables, with all of them in sight */
    fromGuests = document.body.classList.contains("is-guests"); zoom = place; view(fromGuests ? seatView : now());
  } else render();
  if (picked) hint(phone() && now() === "floor" ? `Tap a table, then a seat for ${guest(id).name}.` : `Now choose a seat for ${guest(id).name}.`, true); else $("#hint").hidden = true;
}
/* On a phone, someone seating people from the guest list gets a way straight back to it. */
function seatedHint(text) {
  hint(text); if (!phone() || !fromGuests) return;
  fromGuests = false;
  if (S.guests.some(g => !where(g.id))) $("#hint").append(el("button", { type: "button", onclick: () => { $("#hint").hidden = true; view("guests"); } }, "Seat another"));
}
function hint(text, sticky) {
  clearTimeout(hintTimer); const h = $("#hint");
  h.replaceChildren(el("span", {}, text));
  if (sticky) h.append(el("button", { type: "button", onclick: () => { picked = null; h.hidden = true; render(); } }, "Cancel"));
  h.hidden = false; if (!sticky) hintTimer = setTimeout(() => h.hidden = true, 4000);
}

/* ---------- finding names ---------- */
/* Typing part of a name finds the guest: people whose name has a word starting with the text come first. */
function matches(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const rank = g => { const n = g.name.toLowerCase(); return n.startsWith(q) ? 0 : n.split(/[\s(]+/).some(w => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : 9; };
  return S.guests.map(g => [rank(g) + (where(g.id) ? .5 : 0), g]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const exact = q => S.guests.some(g => g.name.toLowerCase() === q.trim().toLowerCase());
const newGuest = name => ({ id: uid("g"), name: name.trim().slice(0, 60), party: "", group: "", maybe: false, note: "" });
const tagOf = g => g.rsvp === "No" ? "declined" : g.maybe ? "maybe" : "";

/* ---------- Google Sheet ---------- */
let lastSync = 0, syncing = false;
const savedCode = () => { try { return localStorage.getItem(CODE_KEY) || ""; } catch { return ""; } };
async function sync(code, quiet) {
  if (syncing) return; syncing = true; $("#sync").disabled = true;
  try {
    const res = await fetch(SHEET_URL, { method: "POST", body: new URLSearchParams({ action: "seating_guests", passcode: code }) });
    const d = await res.json();
    if (d.result === "success") { lastSync = Date.now(); try { localStorage.setItem(CODE_KEY, code); } catch {} const mine = d.guests.filter(r => String(r.group).trim().toLowerCase() === SHOW_GROUP.toLowerCase());
      if (!mine.length) return `No one in your sheet is in ${SHOW_GROUP}, so nothing was changed.`;
      mergeSheet(mine, quiet); return ""; }
    if (d.result === "wrong_passcode") { try { localStorage.removeItem(CODE_KEY); } catch {} return "That passcode doesn't match the one in your sheet."; }
    return d.result === "locked" ? "Too many wrong tries. Wait 15 minutes and try again."
      : d.result === "not_set_up" ? "Your sheet has no passcode yet. Type one in cell B1 of its Seating tab." : "The sheet couldn't be read. Try again in a minute.";
  } catch { return "Couldn't reach your Google Sheet. Check your connection and try again."; }
  finally { syncing = false; $("#sync").disabled = false; label(); }
}
/* The sheet decides who is on the list. Seats, notes and names you changed here are kept. */
function mergeSheet(rows, quiet) {
  const before = JSON.stringify(S), seen = new Set(), added = [], count = {};
  rows.forEach(r => count[r.name] = (count[r.name] || 0) + 1);
  const auto = /^Group \d+$/; /* group labels that came from the sheet, not typed here */
  for (const r of rows) {
    const pid = String(r.party).replace(/^P0*/i, "p"), sid = pid + "_" + r.slot; seen.add(sid);
    const src = String(r.name).slice(0, 60), shown = (count[r.name] > 1 ? `${src} (${r.party})` : src).slice(0, 60);
    let g = S.guests.find(x => (x.sid || x.id) === sid) || S.guests.find(x => !x.sid && !/^p\d+_/.test(x.id) && x.name.toLowerCase() === src.toLowerCase());
    if (!g) { g = { id: S.guests.some(x => x.id === sid) ? uid("g") : sid, name: shown, group: r.group, note: "" }; S.guests.push(g); added.push(g.name); }
    else if ((g.src ? g.src !== src : !r.plusOne && !g.name.startsWith(src)) || / \(Group \d+\)$/.test(g.name)) g.name = shown;
    Object.assign(g, { sid, src, party: pid, group: !g.group || auto.test(g.group) ? r.group : g.group, maybe: !r.invited && r.rsvp !== "Yes", rsvp: r.rsvp || undefined });
  }
  const gone = S.guests.filter(g => /^p\d+_\d$/.test(g.sid || g.id) && !seen.has(g.sid || g.id)), stay = gone.filter(g => where(g.id));
  S.guests = S.guests.filter(g => !gone.includes(g) || stay.includes(g));
  if (picked && !guest(picked)) picked = null;
  S = clean(S);
  if (JSON.stringify(S) !== before) { persist(); render(); } else if (quiet) return;
  const no = S.guests.filter(g => g.rsvp === "No" && where(g.id));
  const parts = [added.length ? `${added.length} added` : "", no.length ? `${no.map(g => g.name).join(", ")} declined but still seated` : "", stay.length ? `${stay.map(g => g.name).join(", ")} no longer in ${SHOW_GROUP} but still seated` : ""].filter(Boolean);
  if (parts.length || !quiet) hint(parts.length ? `Guest list updated: ${parts.join("; ")}.` : "Guest list is up to date.");
}
const label = () => { $("#sync").hidden = !SHEET_URL; $("#sync").textContent = savedCode() ? "Refresh guests" : "Connect Google Sheet"; };
function connectDialog(error) {
  const box = el("input", { type: "password", autocomplete: "off", required: true, minLength: 8 }), msg = el("p", { role: "alert" }, error || ""), go = el("button", { type: "submit", class: "primary end" }, "Connect");
  show(formOf(async () => { go.disabled = true; msg.textContent = "Connecting…"; const err = await sync(box.value.trim()); go.disabled = false; if (err) msg.textContent = err; else dlg.close(); },
    el("h3", {}, "Connect your guest list"), el("p", {}, "Enter the passcode from cell B1 of the Seating tab in your RSVP sheet. This device will remember it."),
    field("Passcode", box), msg, el("div", { class: "row" }, btn("Cancel", () => dlg.close()), go)));
}

/* ---------- drawing ---------- */
function shapeOf(t) {
  const n = t.seats.length, at = [];
  if (t.shape === "round") {
    const r = Math.max(74, n * 10.4);
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n + (t.rot || 0) * Math.PI / 180; at.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const d = Math.max(84, 2 * r - 74); return { at, w: d, h: d };
  }
  if (t.shape === "head") { for (let i = 0; i < n; i++) at.push([(i - (n - 1) / 2) * 63, 41]); return { at, w: Math.max(126, n * 63), h: 52 }; }
  if (t.shape === "sweet") { for (let i = 0; i < n; i++) at.push([53, (i - (n - 1) / 2) * 40]); return { at, w: 44, h: Math.max(124, n * 40) }; }
  /* long tables: 2 feet a person, 2.5 feet across */
  const a = Math.ceil(n / 2), side = t.shape === "long";
  for (let i = 0; i < n; i++) {
    const row = i < a ? 0 : 1, len = row ? n - a : a, k = ((row ? i - a : i) - (len - 1) / 2) * 40;
    at.push(side ? [k, row ? 51 : -51] : [row ? 56 : -56, k]);
  }
  return side ? { at, w: Math.max(80, a * 40), h: 50, turn: true } : { at, w: 50, h: Math.max(80, a * 40) };
}
/* Puts the seats, name and handle where they belong for the table's angle. Names never end up upside down. */
function pose(t, box) {
  const s = shapeOf(t), rot = t.rot || 0, round = t.shape === "round", spin = box.querySelector(".spin"), lab = box.querySelector(".lab");
  const flip = a => (a = turned(a)) > 90 && a <= 270 ? "rotate(180deg)" : "";
  box.style.transform = round || !rot ? "" : `rotate(${rot}deg)`;
  box.classList.toggle("angled", !round && rot % 180 !== 0);
  lab.style.transform = round || !rot ? "" : isHead(t) ? flip(rot + (t.shape === "sweet" ? 90 : 0)) : `rotate(${-rot}deg)`;
  box.querySelectorAll(".seat").forEach((n, i) => {
    const [x, y] = s.at[i];
    n.style.left = x - (s.turn ? 12.5 : 28.5) + "px"; n.style.top = y - (s.turn ? 25 : 12.5) + "px";
    n.style.transform = round || !rot ? "" : flip(rot + (s.turn ? 90 : 0));
  });
  const a = (rot - 90) * Math.PI / 180, r = s.h / 2 - 14, [x, y] = round ? [Math.cos(a) * r, Math.sin(a) * r] : s.w > s.h ? [s.w / 2 - 14, 0] : [0, s.h / 2 - 14];
  spin.style.left = x - 11 + "px"; spin.style.top = y - 11 + "px";
}
function turn(id, by, focus) {
  change(() => { const t = table(id); t.rot = turned((t.rot || 0) + by); });
  if (focus) document.querySelector(`[data-spin="${id}"]`)?.focus();
}
function drawRooms() {
  const NS = "http://www.w3.org/2000/svg", mk = (t, a, txt) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (txt) n.textContent = txt; return n; };
  const svg = mk("svg", { viewBox: `${-PAD} ${-PAD} ${W} ${H}`, width: W, height: H, class: "rooms", role: "img", "aria-label": "Outline of Bacchus: bistro and first garden side by side with the wine bar, dining room and second garden" });
  ROOMS.forEach(o => { svg.append(mk("rect", { x: o.x, y: o.y, width: o.w, height: o.h, class: o.garden ? "garden" : "indoor in" }));
    const t = mk("text", { class: o.garden ? "" : "in", x: o.x + 14, y: o.y ? o.y + 24 : -8 }, o.name); if (o.size) t.append(mk("tspan", { dx: 10, class: "ft" }, o.size)); svg.append(t); });
  svg.append(mk("path", { d: "M1100 122v80M1540 540v80", class: "door" }), mk("path", { d: "M440 324h70", class: "door in" }), mk("path", { d: "M1540 324h260", class: "rail" }),
    mk("circle", { cx: 1625, cy: 276, r: 42, class: "clear" }), mk("circle", { cx: 1625, cy: 270, r: 15, class: "tree" }), mk("text", { x: 1625, y: 303, "text-anchor": "middle", class: "ft" }, "tree"),
    mk("text", { transform: "translate(-9 418) rotate(-90)", "text-anchor": "middle", class: "ft in" }, "Atlantic Avenue"),
    mk("text", { transform: "translate(1089 162) rotate(-90)", "text-anchor": "middle", class: "ft out" }, "Bistro door"), mk("text", { x: 1528, y: 584, "text-anchor": "end", class: "ft out" }, "Dining room door"));
  return svg;
}
function render() {
  const seated = S.tables.reduce((n, t) => n + t.seats.filter(Boolean).length, 0), total = S.tables.reduce((n, t) => n + t.seats.length, 0);
  const q = $("#search").value.trim().toLowerCase(), hit = g => !q || g.name.toLowerCase().includes(q);
  const pool = S.guests.filter(g => !where(g.id));
  $("#counts").textContent = phone() ? `${seated} of ${total} seats filled` : `${total} seats at ${S.tables.length} tables: ${seated} filled, ${total - seated} open`;
  $("#pool-n").textContent = `(${pool.length})`;
  $("#undo").disabled = !past.length; $("#redo").disabled = !future.length;
  for (const v of ["floor", "list", "guests"]) $("#v-" + v).setAttribute("aria-pressed", v === now());
  $("#v-guests").textContent = pool.length ? `Guests (${pool.length})` : "Guests";

  const shown = q ? matches(q) : pool;
  const scroll = $("#pool-list").scrollTop;
  $("#pool-list").replaceChildren(...shown.map(g => {
    const w = where(g.id), mate = !w && g.party && S.guests.some(x => x.id !== g.id && x.party === g.party);
    return el("li", {}, nameButton(g, w ? w.t.name : tagOf(g) ? tagOf(g) : mate ? "pair" : ""),
      el("button", { type: "button", class: "edit", onclick: () => guestDialog(g.id), "aria-label": "Edit " + g.name }, "Edit"));
  }));
  if (q && !exact(q)) $("#pool-list").append(el("li", {}, btn(`Add “${$("#search").value.trim()}” as a new guest`, addTyped, "link addnew")));
  if (!shown.length && !q) $("#pool-list").append(el("li", { class: "empty" }, S.guests.length > 2 ? "Everyone has a seat." : "Type a name above, or connect your Google Sheet to load your list."));
  $("#pool-list").scrollTop = scroll;

  const inside = S.tables.filter(t => !inGarden(t)).length;
  $(".note").textContent = (place === "gardens" && inside ? `${inside} table${inside > 1 ? "s are" : " is"} indoors. Choose Whole restaurant to see ${inside > 1 ? "them" : "it"}. ` : "") +
    (!phone() ? NOTE : arranging ? "Drag a table to move it, or its ↻ to turn it. Tap Done when you finish." : "Tap a table to zoom in, then tap a seat. Pinch to zoom.");
  $("#world").replaceChildren(drawRooms(), ...S.tables.map(t => {
    const s = shapeOf(t), box = el("div", { class: "tbl" + (inGarden(t) ? "" : " in"), data: { t: t.id }, style: { left: t.x + "px", top: t.y + "px" } });
    const n = t.seats.filter(Boolean).length;
    box.append(el("button", { type: "button", class: "top " + t.shape, data: { top: t.id }, style: { width: s.w + "px", height: s.h + "px", left: -s.w / 2 + "px", top: -s.h / 2 + "px" }, "aria-label": `${t.name}, ${n} of ${t.seats.length} seats filled` },
      el("span", { class: "lab" }, el("b", {}, t.name), isHead(t) ? null : el("small", {}, `${n} of ${t.seats.length}`))));
    t.seats.forEach((id, i) => {
      const g = id && guest(id);
      box.append(el("button", { type: "button", data: g ? { t: t.id, i, g: id } : { t: t.id, i }, title: g ? g.name + (g.note ? "\n" + g.note : "") : "Open seat",
        class: "seat" + (g ? "" : " free") + (s.turn ? " turn" : "") + (g && g.maybe ? " maybe" : "") + (id && id === picked ? " sel" : "") + (q && !(g && hit(g)) ? " dim" : ""),
        "aria-label": g ? `${g.name}, ${t.name} seat ${i + 1}` : `Open seat ${i + 1} at ${t.name}`,
        style: g ? { "--c": color(g) } : {} }, g ? short(g) : "+"));
    });
    box.append(el("button", { type: "button", class: "spin", data: { spin: t.id }, title: "Drag to turn the table. Click for a quarter turn.", "aria-label": `Turn ${t.name}, now at ${t.rot || 0} degrees` }, "↻"));
    pose(t, box); return box;
  }));

  $("#list").replaceChildren(...S.tables.map(t => el("div", { class: "card", data: { t: t.id } },
    el("header", {}, el("h3", {}, t.name), el("small", { class: "phone" }, `${t.seats.filter(Boolean).length} of ${t.seats.length}`), el("button", { type: "button", onclick: () => tableDialog(t.id), "aria-label": "Edit " + t.name }, "Edit")),
    el("ol", {}, ...t.seats.map((id, i) => {
      const g = id && guest(id), b = g ? nameButton(g, tagOf(g)) : el("button", { type: "button", class: "gname free" }, "+ Add a guest");
      b.dataset.t = t.id; b.dataset.i = i; if (q && !(g && hit(g))) b.classList.add("dim");
      return el("li", {}, b);
    })))));
  size();
}
const nameButton = (g, tag) => el("button", { type: "button", class: "gname" + (g.id === picked ? " sel" : "") + (g.maybe ? " maybe" : ""), data: { g: g.id }, title: g.note || "" },
  el("span", { class: "dot", style: { "--c": color(g) } }), el("b", {}, g.name), tag ? el("small", {}, tag) : null);
/* place is the part of the restaurant on screen. zoom is the same word when it fits the window, or a number. */
const inGarden = t => ROOMS.some(o => o.garden && t.x - PAD > o.x && t.x - PAD < o.x + o.w && t.y - PAD > o.y && t.y - PAD < o.y + o.h);
const NOTE = "Drag a table to move it, or its ↻ to turn it. Outline from city building records. Table spots are estimates until Bacchus confirms a floor plan.";
function showPlace(p) { zoom = place = p; $("#world").classList.toggle("only-gardens", p === "gardens"); render(); size(true); }
const AREA = { gardens: { x: 1100, y: 0, w: 1014 + PAD * 2, h: H }, all: { x: 0, y: 0, w: W, h: H } };
const boxSize = () => { const b = $("#world-size"); return [b.clientWidth || 800, b.clientHeight || 600]; };
const scale = () => { if (typeof zoom === "number") return zoom; const a = AREA[zoom], [w, h] = boxSize(); return Math.max(phone() ? .1 : zoom === "gardens" ? .62 : .2, Math.min(1.4, w / a.w, h / a.h) * .995); };
function size(go) {
  const z = scale(), w = $("#world"), b = $("#world-size"), cut = AREA[place].x; /* everything left of the gardens is cut off in the gardens view */
  Object.assign(w.style, { width: W + "px", height: H + "px", transform: `translateX(${-cut * z}px) scale(${z})`, marginRight: W * (z - 1) - cut * z + "px", marginBottom: H * (z - 1) + "px" });
  $("#z-garden").setAttribute("aria-pressed", place === "gardens"); $("#z-all").setAttribute("aria-pressed", place === "all");
  w.classList.toggle("far", far()); $("#floor").classList.toggle("whole", typeof zoom === "string");
  if (go && typeof zoom === "string") b.scrollTo(0, 0);
}
/* Fills a phone screen with one table, so its seats are big enough to tap. */
function zoomTo(t) {
  const [w, h] = boxSize(), s = shapeOf(t), xs = s.at.map(p => Math.abs(p[0])), ys = s.at.map(p => Math.abs(p[1]));
  let tw = 2 * Math.max(s.w / 2, ...xs) + 66, th = 2 * Math.max(s.h / 2, ...ys) + 60; if ((t.rot || 0) % 180) tw = th = Math.max(tw, th);
  zoom = Math.max(1, Math.min(1.6, w / tw, h / th)); size();
  $("#world-size").scrollTo((t.x - AREA[place].x) * zoom - w / 2, t.y * zoom - h / 2);
}
function zoomBy(f) {
  const b = $("#world-size"), [w, h] = boxSize(), z = scale(), cx = (b.scrollLeft + w / 2) / z, cy = (b.scrollTop + h / 2) / z;
  zoom = Math.min(2.5, Math.max(phone() ? .15 : .2, z * f)); size(); b.scrollTo(cx * zoom - w / 2, cy * zoom - h / 2);
}

/* ---------- pop-ups ---------- */
const dlg = $("#dlg");
function show(form) { if (phone()) { form.tabIndex = -1; form.autofocus = true; } /* keeps the keyboard down until a box is tapped */ dlg.replaceChildren(form); if (!dlg.open) dlg.showModal(); }
const btn = (label, fn, cls = "") => el("button", { type: "button", class: cls, onclick: fn }, label);
const field = (label, input) => el("label", {}, label, input);
const formOf = (submit, ...kids) => el("form", { onsubmit: e => { e.preventDefault(); submit(); } }, ...kids);
dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });

function guestDialog(id) {
  const g = guest(id), w = where(id);
  const name = el("input", { value: g.name, maxLength: 60, required: true }), group = el("input", { value: g.group, maxLength: 40, placeholder: "For example, Grace's family" });
  const note = el("input", { value: g.note, maxLength: 300, placeholder: "Vegetarian, near the door" }), maybe = el("input", { type: "checkbox", checked: g.maybe });
  show(formOf(() => { if (!name.value.trim()) return name.focus(); dlg.close(); change(() => Object.assign(guest(id), { name: name.value.trim(), group: group.value.trim(), note: note.value.trim(), maybe: maybe.checked })); },
    el("h3", {}, g.name), w ? el("p", {}, `${w.t.name}, seat ${w.i + 1}`) : null,
    w ? el("div", { class: "row" }, btn("Take out of seat", () => { dlg.close(); change(() => unseat(id)); }), btn("Move to another seat", () => { dlg.close(); picked = null; pick(id); })) : null,
    field("Name", name), field("Group", group), field("Note", note), el("label", { class: "check" }, maybe, "Might not come"),
    el("div", { class: "row" }, btn("Remove from list", () => { dlg.close(); change(() => { unseat(id); S.guests = S.guests.filter(x => x.id !== id); if (picked === id) picked = null; }); hint(`${g.name} removed. Undo brings them back.`); }, "danger"),
      el("button", { type: "submit", class: "primary end" }, "Save"))));
}
function seatDialog(tid, i) {
  const box = el("input", { placeholder: "Type a name", maxLength: 60, "aria-label": "Guest name", autocomplete: "off" }), list = el("div", { class: "pick" });
  let at = 0, opts = [];
  const seat = g => { dlg.close(); seatAt(g.id, tid, i); };
  const addNew = () => { const n = box.value.trim(); if (!n) return; dlg.close(); change(() => { const g = newGuest(n); S.guests.push(g); table(tid).seats[i] = g.id; }); };
  const mark = () => { [...list.querySelectorAll("button")].forEach((b, k) => { b.classList.toggle("on", k === at && !!box.value.trim()); if (k === at) b.scrollIntoView({ block: "nearest" }); }); };
  const draw = () => {
    const q = box.value.trim(), found = q ? matches(q) : S.guests.filter(g => !where(g.id));
    opts = found.map(g => { const w = where(g.id), b = nameButton(g, w ? "at " + w.t.name : tagOf(g)); b.onclick = () => seat(g); return [b, () => seat(g)]; });
    if (q && !exact(q)) opts.push([btn(`Add “${q}” as a new guest`, addNew, "link addnew"), addNew]);
    at = 0; list.replaceChildren(...opts.map(o => o[0])); list.scrollTop = 0;
    if (!opts.length) list.append(el("p", {}, "Everyone on your list has a seat. Type a name to add someone."));
    mark();
  };
  box.oninput = draw;
  box.onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && opts.length) { e.preventDefault(); at = (at + d + opts.length) % opts.length; mark(); } };
  draw();
  show(formOf(() => box.value.trim() && opts[at]?.[1](), el("h3", {}, table(tid).name), box, list, el("div", { class: "row" }, btn("Cancel", () => dlg.close()))));
}
function tableDialog(id) {
  const t = table(id), name = el("input", { value: t.name, maxLength: 40 });
  const shape = el("select", {}, ...[["round", "Round"], ["long", "Long, side to side"], ["tall", "Long, front to back"], ["sweet", "Sweetheart, facing left"], ["head", "Head table, facing down"]].map(([v, l]) => el("option", { value: v }, l)));
  shape.value = t.shape;
  const angle = el("input", { type: "number", min: -360, max: 360, step: 1, value: t.rot || 0 });
  const seats = el("input", { type: "number", min: 1, max: MAX, value: t.seats.length, required: true });
  show(formOf(() => {
    const n = Math.min(MAX, Math.max(1, Math.round(+seats.value) || t.seats.length)); let out = [];
    dlg.close();
    change(() => {
      const t = table(id); t.name = name.value.trim() || t.name;
      const now = turned(+angle.value || 0); t.rot = shape.value !== t.shape && now === (t.rot || 0) ? 0 : now; /* a new shape starts straight */
      t.shape = shape.value;
      if (n >= t.seats.length) t.seats = [...t.seats, ...Array(n - t.seats.length).fill(null)];
      else { /* drop empty seats first, so people keep their places where possible */
        while (t.seats.length > n && t.seats.includes(null)) t.seats.splice(t.seats.lastIndexOf(null), 1);
        out = t.seats.splice(n);
      }
    });
    if (out.length) hint(`${out.map(x => guest(x).name).join(", ")} moved back to Not seated.`);
  }, el("h3", {}, t.name), field("Table name", name), field("Shape", shape), field("Turned, in degrees clockwise", angle), field("Number of seats", seats),
    el("div", { class: "row" }, btn("Remove table", () => { dlg.close(); const n = t.seats.filter(Boolean).length; change(() => S.tables = S.tables.filter(x => x.id !== id)); hint(`${t.name} removed.` + (n ? ` Its guests are back in Not seated.` : "")); }, "danger"),
      el("button", { type: "submit", class: "primary end" }, "Save"))));
}
function manyDialog() {
  const box = el("textarea", { rows: 9, placeholder: "Jane Smith & John Smith\nAlex Jones", "aria-label": "Guest names" });
  show(formOf(() => {
    const rows = box.value.split(/\n/).map(l => l.split(/\s*[&,\t]\s*|\s+and\s+/).map(x => x.trim().slice(0, 60)).filter(Boolean)).filter(r => r.length);
    dlg.close(); if (!rows.length) return;
    change(() => rows.forEach(r => { const party = r.length > 1 ? uid("p") : ""; r.forEach(name => S.guests.push({ id: uid("g"), name, party, group: "", maybe: false, note: "" })); }));
    hint(`${rows.flat().length} guests added.`);
  }, el("h3", {}, "Paste a list"), el("p", {}, "One invitation per line. Put couples on the same line with an & between them."), box,
    el("div", { class: "row" }, btn("Cancel", () => dlg.close()), el("button", { type: "submit", class: "primary end" }, "Add guests"))));
}

function layoutDialog() {
  const opt = (label, shape) => btn(label, () => { dlg.close(); change(() => arrange(S.tables, shape)); if (phone()) view("floor"); showPlace("gardens"); hint("Tables rearranged and straightened. Everyone kept their seat, and Undo puts it back."); });
  show(formOf(() => dlg.close(), el("h3", {}, "Arrange tables"), el("p", {}, "Four tables go in the first garden and up to six in the second. Joined tables sit end to end, so two tables of 10 make one of 20. Long tables are drawn to scale. Round ones are drawn a little large so names fit."),
    opt("Long tables, joined", "joined"), opt("Long tables, separate", "separate"), opt("Round tables", "round"),
    el("div", { class: "row" }, btn("Cancel", () => dlg.close(), "end"))));
}

/* ---------- clicks and dragging ---------- */
document.addEventListener("click", e => {
  if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); return; }
  if (dlg.contains(e.target)) return;
  const b = e.target.closest("[data-g],[data-i],[data-top],[data-spin]"); if (!b) return;
  const near = b.closest(".tbl"); if (near && far() && !arranging) return zoomTo(table(near.dataset.t));
  if (b.dataset.spin) return turn(b.dataset.spin, 90, !e.detail);
  const { g, t, i, top } = b.dataset;
  if (picked && picked !== g && (i != null || top)) { const p = picked; picked = null; $("#hint").hidden = true; render(); return top ? seatAtTable(p, top) : seatAt(p, t, +i); }
  if (top) return tableDialog(top);
  if (i != null) return g ? guestDialog(g) : seatDialog(t, +i);
  if (where(g)) return guestDialog(g);
  pick(g);
}, true);

document.addEventListener("pointerdown", e => {
  dragged = false;
  if (e.button || dlg.open || !e.isPrimary) return;
  if (phone() && !arranging && e.target.closest("[data-top]")) return; /* on phones, tables only move after Move tables */
  const knob = e.target.closest("[data-spin]"); if (knob) return startTurn(e, knob);
  const top = e.target.closest("[data-top]"), g = e.target.closest("[data-g]");
  if (!top && (!g || e.pointerType === "touch")) return; /* on phones, tap a guest and then a seat */
  const x0 = e.clientX, y0 = e.clientY, z = scale(); let ghost, moving = false, over = null;
  const t = top && table(top.dataset.top), start = t && { x: t.x, y: t.y }, before = JSON.stringify(S), box = top && top.parentNode;
  const target = ev => { const n = document.elementFromPoint(ev.clientX, ev.clientY); return n && (n.closest(".seat,.card [data-i]") || n.closest(".tbl,.card,#pool")); };
  const move = ev => {
    if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
    if (!moving) { moving = true; if (g && !top) document.body.append(ghost = el("div", { class: "ghost" }, guest(g.dataset.g).name)); }
    if (t) {
      t.x = Math.min(W - 40, Math.max(40, Math.round((start.x + (ev.clientX - x0) / z) / 10) * 10));
      t.y = Math.min(H - 30, Math.max(30, Math.round((start.y + (ev.clientY - y0) / z) / 10) * 10));
      box.style.left = t.x + "px"; box.style.top = t.y + "px";
    } else {
      ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px";
      const n = target(ev); if (n !== over) { over?.classList.remove("over"); over = n; over?.classList.add("over"); }
    }
  };
  const end = ev => {
    stopDrag = null; ["pointermove", "pointerup", "pointercancel"].forEach((k, i) => removeEventListener(k, i ? end : move));
    ghost?.remove(); over?.classList.remove("over");
    if (!moving) return;
    dragged = true; setTimeout(() => dragged = false, 0);
    if (t) {
      if (ev.type === "pointercancel") { S = JSON.parse(before); return render(); }
      if (place === "gardens" && !inGarden(t)) { S = JSON.parse(before); hint("To move a table indoors, choose Whole restaurant first."); return render(); }
      past.push(before); future = []; persist(); return render();
    }
    if (ev.type === "pointercancel") return;
    const n = target(ev), id = g.dataset.g; if (!n) return;
    picked = null; $("#hint").hidden = true;
    if (n.id === "pool") { if (where(id)) change(() => unseat(id)); }
    else if (n.dataset.i != null) seatAt(id, n.dataset.t, +n.dataset.i);
    else seatAtTable(id, n.dataset.t);
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  stopDrag = () => end({ type: "pointercancel" });
});

/* Two fingers zoom the room around the point between them. */
let pinch = null;
$("#world-size").addEventListener("touchstart", e => {
  if (e.touches.length !== 2) return void (pinch = null);
  if (arranging && stopDrag) { stopDrag(); stopDrag = null; }
  const at = fingers(e), z = scale(), b = $("#world-size"); pinch = { d: at.d, z, x: (b.scrollLeft + at.x) / z, y: (b.scrollTop + at.y) / z };
}, { passive: true });
$("#world-size").addEventListener("touchmove", e => {
  if (!pinch || e.touches.length !== 2) return;
  if (e.cancelable) e.preventDefault();
  const at = fingers(e); zoom = Math.min(2.5, Math.max(.15, pinch.z * at.d / pinch.d)); size();
  $("#world-size").scrollTo(pinch.x * zoom - at.x, pinch.y * zoom - at.y);
}, { passive: false });
["touchend", "touchcancel"].forEach(k => $("#world-size").addEventListener(k, () => pinch = null));
function fingers(e) {
  const [p, q] = e.touches, r = $("#world-size").getBoundingClientRect();
  return { d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) || 1, x: (p.clientX + q.clientX) / 2 - r.left, y: (p.clientY + q.clientY) / 2 - r.top };
}

/* Dragging the handle turns the table around its middle, 15 degrees at a time. Hold Shift for single degrees. */
function startTurn(e, knob) {
  const t = table(knob.dataset.spin), box = knob.parentNode, c = box.getBoundingClientRect(), before = JSON.stringify(S), from = t.rot || 0;
  const at = ev => Math.atan2(ev.clientY - c.top, ev.clientX - c.left) * 180 / Math.PI, a0 = at(e); let moving = false;
  const move = ev => {
    if (!moving && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
    moving = true; const step = ev.shiftKey ? 1 : 15;
    t.rot = turned(Math.round((from + at(ev) - a0) / step) * step); pose(t, box); hint(`${t.name}: ${t.rot}°`);
  };
  const end = ev => {
    stopDrag = null; ["pointermove", "pointerup", "pointercancel"].forEach((k, i) => removeEventListener(k, i ? end : move));
    if (!moving) return;
    dragged = true; setTimeout(() => dragged = false, 0);
    if (ev.type === "pointercancel") { S = JSON.parse(before); $("#hint").hidden = true; }
    else if (t.rot !== from) { past.push(before); if (past.length > 100) past.shift(); future = []; persist(); }
    render();
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  stopDrag = () => end({ type: "pointercancel" });
}

/* ---------- toolbar ---------- */
function addTyped() {
  const n = $("#search").value.trim(); if (!n) return;
  $("#search").value = ""; change(() => S.guests.unshift(newGuest(n))); $("#pool-list").scrollTop = 0; hint(`${n} added.`);
}
$("#add-form").onsubmit = e => {
  e.preventDefault(); const m = matches($("#search").value)[0]; if (!m) return addTyped();
  if (where(m.id)) return guestDialog(m.id);
  $("#search").value = ""; if (picked !== m.id) pick(m.id); else render();
};
$("#sync").onclick = async () => { const c = savedCode(); if (!c) return connectDialog(); const err = await sync(c); if (err) savedCode() ? hint(err) : connectDialog(err); };
addEventListener("focus", () => { const c = savedCode(); if (SHEET_URL && c && !dlg.open && Date.now() - lastSync > 60000) sync(c, true); });
$("#arrange").onclick = layoutDialog;
$("#add-many").onclick = manyDialog;
$("#search").oninput = render;
$("#undo").onclick = () => step(past, future); $("#redo").onclick = () => step(future, past);
$("#add-table").onclick = () => { const nums = S.tables.map(t => +(/^Table (\d+)$/.exec(t.name) || [])[1] || 0), id = uid("t");
  change(() => S.tables.push({ id, name: "Table " + (Math.max(0, ...nums) + 1), shape: S.tables.some(t => t.shape === "round") ? "round" : "tall", x: 1820 + PAD, y: 585 + PAD, seats: Array(10).fill(null) })); if (phone()) view("floor"); tableDialog(id); };
const view = v => {
  if (v !== "guests") { seatView = v; document.body.classList.toggle("is-list", v === "list"); }
  document.body.classList.toggle("is-guests", v === "guests"); render(); size(true);
};
for (const v of ["floor", "list", "guests"]) $("#v-" + v).onclick = () => view(v);
const menu = open => { $("#extras").classList.toggle("open", open); $("#more").setAttribute("aria-expanded", open); };
$("#more").onclick = () => menu(!$("#extras").classList.contains("open"));
document.addEventListener("click", e => { if (!e.target.closest("#more")) menu(false); }, true);
const arrangeMode = on => { arranging = on; $("#floor").classList.toggle("moving", on); $("#z-move").setAttribute("aria-pressed", on); $("#z-move").textContent = on ? "Done" : "Move tables"; render(); };
$("#z-move").onclick = () => arrangeMode(!arranging);
$("#z-fit").onclick = () => showPlace(place);
PHONE.addEventListener("change", () => { zoom = place; menu(false); arrangeMode(false); size(true); });
$("#z-in").onclick = () => zoomBy(1.25); $("#z-out").onclick = () => zoomBy(.8);
$("#z-garden").onclick = () => showPlace("gardens"); $("#z-all").onclick = () => showPlace("all");
$("#print").onclick = () => print();
$("#save").onclick = () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })), download: `seating-chart-${new Date().toLocaleDateString("en-CA")}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$("#open").onclick = () => $("#file").click();
$("#file").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { const d = clean(JSON.parse(await f.text())); change(() => S = d); hint("File opened. Undo brings back what you had before."); }
  catch { hint("That file isn't a seating chart. Choose one made with Save file."); }
};
addEventListener("keydown", e => {
  const knob = e.target.closest?.("[data-spin]"), by = { ArrowRight: 15, ArrowDown: 15, ArrowLeft: -15, ArrowUp: -15 }[e.key];
  if (knob && by) { e.preventDefault(); return turn(knob.dataset.spin, by, true); }
  if (e.key === "Escape" && $("#extras").classList.contains("open")) { menu(false); $("#more").focus(); }
  if (e.key === "Escape" && picked) { picked = null; $("#hint").hidden = true; render(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !dlg.open && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
});
addEventListener("resize", () => size(true));
addEventListener("storage", e => { if (e.key === KEY) { const d = load(); if (d) { S = d; past = []; future = []; picked = null; if (dlg.open) dlg.close(); render(); } } });
view("floor");
label(); if (SHEET_URL && savedCode()) sync(savedCode(), true);
