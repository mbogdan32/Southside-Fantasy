/* Southside league injury news: rostered players that have been ruled out,
   listed doubtful or questionable, or placed on injured reserve.
   Reads ESPN's public NFL injury report and refreshes every 5 minutes. */
(function () {
  const FEED = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries";
  // Yahoo injury tags at the last update, used only if ESPN can't be reached.
  const YAHOO = {"26662":"Q","27535":"O","27581":"IR","28534":"Q","30121":"O","30125":"IR","30972":"IR","30994":"O","31856":"Q","31868":"O","31883":"IR","31905":"IR","32687":"D","33398":"O","33508":"Q","33538":"IR","33998":"IR","34008":"IR","40048":"Q","40059":"Q","40097":"Q","40883":"O","40889":"IR","40905":"IR","40993":"O","41902":"Q","42025":"O","42626":"O","42744":"O"};
  const SHORT = {"Out":"O","Doubtful":"D","Questionable":"Q","Injured Reserve":"IR","Suspension":"SUSP","Physically Unable to Perform":"PUP"};
  const LABEL = {O:"Out", D:"Doubtful", Q:"Questionable", IR:"Injured reserve", SUSP:"Suspended", PUP:"PUP list"};
  const RANK = {O:0, IR:1, SUSP:1, PUP:1, D:2, Q:3};
  const POS = {QB:"QB", RB:"RB", FB:"RB", WR:"WR", TE:"TE", PK:"K", K:"K"};
  const norm = s => String(s).toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").replace(/[^a-z]/g, "");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  let D = null, byKey = {}, owner = {}, status = {}, items = [], lineups = {}, updated = null, source = "";

  async function loadData() {
    if (window.SSFL_DATA) return window.SSFL_DATA;
    const t = await fetch("league_data.js", {cache: "no-store"}).then(r => r.text());
    return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
  }

  function index() {
    Object.entries(D.rosters).forEach(([team, list]) => list.forEach(p => {
      owner[p[3]] = {team, p};
      if (p[1] !== "DEF") byKey[norm(p[0]) + "|" + p[1]] = p[3];
    }));
  }

  async function loadLineups() {
    if (!D.sheetUrl) return;
    try {
      const d = await fetch(D.sheetUrl + (D.sheetUrl.includes("?") ? "&" : "?") + "t=" + Date.now()).then(r => r.json());
      if (d && d.ok) lineups = d.lineups || {};
    } catch (e) {}
  }

  const starting = team => {
    const s = lineups[D.keys[team]], R = D.repl || {};
    return (s && Array.isArray(s.starters)) ? s.starters.map(x => R[x.pid] || x.pid) : (D.defaults[team] || []);
  };

  async function loadFeed() {
    const d = await fetch(FEED + "?t=" + Date.now()).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    const st = {}, out = [];
    (d.injuries || []).forEach(t => (t.injuries || []).forEach(i => {
      const a = i.athlete || {}, pos = POS[(a.position && a.position.abbreviation) || ""];
      if (!pos) return;
      const pid = byKey[norm(a.displayName) + "|" + pos];
      const code = SHORT[i.status];
      if (!pid || !code) return;
      st[pid] = code;
      out.push({pid, code, note: i.shortComment || "", date: i.date ? new Date(i.date) : null, nfl: t.displayName || ""});
    }));
    status = st; items = out; source = "ESPN"; updated = new Date();
  }

  function useYahoo() {
    status = Object.assign({}, YAHOO);
    items = Object.entries(YAHOO).filter(([pid]) => owner[pid]).map(([pid, code]) => ({pid, code, note: "", date: null, nfl: ""}));
    source = "Yahoo"; updated = null;
  }

  const ago = d => {
    if (!d) return "";
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 60) return m <= 1 ? "just now" : m + " min ago";
    const h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? " hr ago" : " hrs ago");
    return d.toLocaleDateString([], {weekday: "short", month: "short", day: "numeric"});
  };

  function css() {
    const s = document.createElement("style");
    s.textContent = `
.nwsec{margin-top:28px} .nwfold>summary{cursor:pointer;list-style:none;display:grid;grid-template-columns:1fr auto;column-gap:12px;row-gap:4px;align-items:center;margin-bottom:0} .nwfold>summary::-webkit-details-marker{display:none} .nwfold>summary h2{grid-column:1;grid-row:1} .nwfold>summary .label{grid-column:1;grid-row:2} .nwfold>summary::after{content:"";width:11px;height:11px;flex:none;border-right:2.5px solid var(--muted);border-bottom:2.5px solid var(--muted);transform:rotate(45deg) translateY(-4px);margin-right:4px;grid-column:2;grid-row:1 / span 2} .nwfold[open]>summary::after{transform:rotate(-135deg) translate(-2px,-2px)} .nwfold[open]>summary{margin-bottom:14px} .nwfold>summary:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.nwlist{list-style:none;margin:0;padding:0}
.nwlist li{display:flex;gap:10px;padding:12px 14px;border-top:1px solid var(--line)}
.nwlist li:first-child{border-top:0}
.nwb{flex:none;min-width:34px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:5px;font:800 .78rem var(--f-label);letter-spacing:.03em;color:#fff;background:#B3261E;padding:0 6px}
.nwb.D{background:#C2410C}.nwb.Q{background:#A16207}.nwb.IR,.nwb.SUSP,.nwb.PUP{background:#6B7280}
.nwm{min-width:0;flex:1}
.nwh{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline}
.nwn{font-weight:700}
.nwp{font:600 .85rem var(--f-label);color:var(--muted)}
.nwt{font-size:.88rem;color:var(--muted);margin-top:2px}
.nwt b{color:var(--ink);font-weight:600}
.nws{display:inline-block;font:700 .72rem var(--f-label);border-radius:4px;padding:0 5px;margin-left:6px;border:1px solid #B3261E;color:#B3261E;vertical-align:1px}
.nwc{font-size:.93rem;margin-top:4px}
.nwa{font-size:.8rem;color:var(--muted);margin-top:3px}
.nwf{color:var(--muted);font-size:.85rem;margin:8px 2px 0}
.nwq>summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;align-items:center;padding:12px 14px;min-height:44px;font:700 1rem var(--f-label)}
.nwq>summary::-webkit-details-marker{display:none}
.nwq>summary::after{content:"";width:8px;height:8px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg) translateY(-3px)}
.nwq[open]>summary::after{transform:rotate(-135deg)}
.nwq[open]>summary{border-bottom:1px solid var(--line)}
.injb{display:inline-block;font:800 .68rem/1.35 var(--f-label);color:#fff;background:#B3261E;border-radius:3px;padding:0 4px;margin-left:5px;vertical-align:1px;letter-spacing:.03em}
.injb.D{background:#C2410C}.injb.Q{background:#A16207}.injb.IR,.injb.SUSP,.injb.PUP{background:#6B7280}
`;
    document.head.appendChild(s);
  }

  function row(it) {
    const o = owner[it.pid]; if (!o) return "";
    const p = o.p, start = starting(o.team).includes(it.pid);
    return `<li><span class="nwb ${it.code}" title="${LABEL[it.code]}">${it.code}</span><div class="nwm">
      <div class="nwh"><span class="nwn">${esc(p[0])}</span><span class="nwp">${esc(p[1])} · ${esc(p[2])}</span></div>
      <div class="nwt"><b>${esc(o.team)}</b>${start ? '<span class="nws">IN STARTING LINEUP</span>' : ' · bench'}</div>
      ${it.note ? `<div class="nwc">${esc(it.note)}</div>` : ""}
      ${it.date ? `<div class="nwa">${LABEL[it.code]} · ${esc(ago(it.date))}</div>` : `<div class="nwa">${LABEL[it.code]}</div>`}</div></li>`;
  }

  function render() {
    const box = document.getElementById("nwBody"); if (!box) return;
    const sort = (a, b) => {
      const sa = starting(owner[a.pid].team).includes(a.pid) ? 0 : 1, sb = starting(owner[b.pid].team).includes(b.pid) ? 0 : 1;
      return (RANK[a.code] - RANK[b.code]) || (sa - sb) || ((b.date || 0) - (a.date || 0));
    };
    const out = items.filter(i => i.code !== "Q" && owner[i.pid]).sort(sort);
    const q = items.filter(i => i.code === "Q" && owner[i.pid]).sort(sort);
    box.innerHTML =
      `<div class="card"><ul class="nwlist">${out.length ? out.map(row).join("") : '<li>No rostered players are ruled out right now.</li>'}</ul></div>` +
      (q.length ? `<details class="card nwq" style="margin-top:10px"><summary>Questionable · ${q.length} ${q.length === 1 ? "player" : "players"}</summary><ul class="nwlist">${q.map(row).join("")}</ul></details>` : "");
    document.getElementById("nwFoot").textContent = source === "ESPN"
      ? `From ESPN's NFL injury report · updated ${updated.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})} · refreshes every 5 minutes.`
      : `ESPN's injury report couldn't be reached, so these are Yahoo's injury tags from Saturday morning.`;
    const n = document.getElementById("nwCount"); if (n) n.textContent = `${out.length} out · ${q.length} questionable`;
  }

  function mount() {
    const anchor = document.getElementById("live") || document.getElementById("pick");
    if (!anchor || document.getElementById("news")) return;
    const sec = document.createElement("section");
    sec.id = "news"; sec.className = "nwsec";
    sec.innerHTML = `<details class="nwfold"><summary class="sec-head"><h2>Injury news</h2><span class="label" id="nwCount">Loading…</span></summary><div id="nwBody"></div><p class="nwf" id="nwFoot"></p></details>`;
    anchor.insertAdjacentElement("afterend", sec);
  }

  async function tick() {
    try { await loadFeed(); } catch (e) { if (!items.length) useYahoo(); }
    await loadLineups();
    render();
    document.dispatchEvent(new CustomEvent("ssfl-news"));
  }

  window.SSFL_NEWS = {
    status: pid => status[pid] || "",
    badge: p => { const c = p && status[p[3]]; return c ? `<span class="injb ${c}" title="${LABEL[c]}">${c}</span>` : ""; }
  };

  async function start() {
    try { D = await loadData(); } catch (e) { return; }
    index(); css(); mount(); useYahoo(); render();
    await tick();
    setInterval(() => { if (!document.hidden) tick(); }, 5 * 60 * 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
