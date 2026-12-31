/* Southside live scoring engine: ESPN game data -> Southside fantasy points.
   Scoring matches the league's Yahoo settings exactly. */
window.SSFL_LIVE = (() => {
  const BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/";
  const espnTeam = t => { const u = String(t || "").toUpperCase(); return u === "WAS" ? "WSH" : u; };
  const SUF = /\b(jr|sr|ii|iii|iv|v)\b/g;
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "").replace(SUF, "").replace(/[^a-z\- ]/g, " ").replace(/\s+/g, " ").trim();
  // "Amon-Ra St. Brown" -> "astbrown"; "J.Chase" -> "jchase"
  const abbrKey = full => { const w = norm(full).split(" "); if (w.length < 2) return w.join(""); return (w[0][0] + w.slice(1).join("")).replace(/[\- ]/g, ""); };
  const tokKey = tok => norm(tok.replace(".", " ")).replace(/[\- ]/g, "");
  const NAME = "([A-Z][A-Za-z'\\-]*\\.[A-Za-z'\\-]+(?:\\.? ?[A-Z][a-z'\\-]+)?)";

  // ---- points ----
  function offense(s) {
    let p = 0;
    p += s.passYds * 0.04 + (s.passYds >= 300 ? 5 : 0) + (s.passYds >= 400 ? 3 : 0);
    p += s.passTD * 4 - s.int * 2;
    p += s.rushAtt * 0.06 + s.rushYds * 0.1 + (s.rushYds >= 100 ? 5 : 0) + (s.rushYds >= 200 ? 5 : 0) + s.rushTD * 6;
    p += s.rec * 1 + s.recYds * 0.1 + (s.recYds >= 100 ? 5 : 0) + (s.recYds >= 200 ? 5 : 0) + s.recTD * 6;
    p += (s.krYds + s.prYds) / 35 + s.retTD * 6 + s.twoPt * 2 - s.fum * 1 - s.fumLost * 1;
    p += s.c40 * 1 + s.c40TD * 2 + s.r40 * 1 + s.r40TD * 2 + s.rec40 * 1 + s.rec40TD * 2;
    p += s.xpMade * 1 - (s.xpAtt - s.xpMade) * 1 + s.fgYds * 0.1;
    return p;
  }
  function paPts(pa) { return pa === 0 ? 12 : pa <= 6 ? 8 : pa <= 13 ? 6 : pa <= 20 ? 4 : pa <= 27 ? 2 : 0; }
  function yaPts(ya) { return ya < 100 ? 5 : ya < 200 ? 4 : ya < 300 ? 3 : ya < 400 ? 2 : ya < 500 ? 1 : 0; }
  function defense(d) {
    return d.sacks * 1 + d.ints * 1 + d.fumRec * 1 + d.td * 6 + d.safety * 3 + d.blk * 2 + d.retTD * 6
      + paPts(d.pa) + yaPts(d.ya) + d.krYds / 40 + d.prYds / 30;
  }

  const blank = () => ({ passYds:0, passTD:0, int:0, rushAtt:0, rushYds:0, rushTD:0, rec:0, recYds:0, recTD:0, fum:0, fumLost:0,
    krYds:0, prYds:0, retTD:0, twoPt:0, c40:0, c40TD:0, r40:0, r40TD:0, rec40:0, rec40TD:0, xpMade:0, xpAtt:0, fgYds:0 });
  const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

  // Parse one ESPN game summary into player stat lines and team defense lines.
  function parseGame(sum) {
    const players = []; // {name, team, key, akey, s}
    const byTeamAkey = {};
    const teams = {};
    const comps = sum.header.competitions[0].competitors;
    comps.forEach(c => { teams[c.team.abbreviation] = { id: c.team.id, score: num(c.score), opp: null }; });
    const ab = comps.map(c => c.team.abbreviation);
    if (ab.length === 2) { teams[ab[0]].opp = ab[1]; teams[ab[1]].opp = ab[0]; }
    const get = (team, name) => {
      const k = team + "|" + norm(name);
      let p = players.find(x => x.k === k);
      if (!p) { p = { k, name, team, akey: abbrKey(name), s: blank() }; players.push(p); (byTeamAkey[team + "|" + p.akey] ||= []).push(p); }
      return p;
    };
    const tdef = {};
    ab.forEach(t => tdef[t] = { sacks:0, ints:0, fumRec:0, td:0, safety:0, blk:0, retTD:0, pa:0, ya:0, krYds:0, prYds:0 });
    (sum.boxscore && sum.boxscore.players || []).forEach(tp => {
      const team = tp.team.abbreviation;
      tp.statistics.forEach(cat => {
        const K = cat.keys || [];
        (cat.athletes || []).forEach(a => {
          const st = a.stats || []; const v = key => st[K.indexOf(key)];
          const p = get(team, a.athlete.displayName); const s = p.s;
          switch (cat.name) {
            case "passing": { s.passYds += num(v("passingYards")); s.passTD += num(v("passingTouchdowns")); s.int += num(v("interceptions")); break; }
            case "rushing": { s.rushAtt += num(v("rushingAttempts")); s.rushYds += num(v("rushingYards")); s.rushTD += num(v("rushingTouchdowns")); break; }
            case "receiving": { s.rec += num(v("receptions")); s.recYds += num(v("receivingYards")); s.recTD += num(v("receivingTouchdowns")); break; }
            case "fumbles": { s.fum += num(v("fumbles")); s.fumLost += num(v("fumblesLost")); break; }
            case "kickReturns": { s.krYds += num(v("kickReturnYards")); s.retTD += num(v("kickReturnTouchdowns")); tdef[team].krYds += num(v("kickReturnYards")); tdef[team].retTD += num(v("kickReturnTouchdowns")); break; }
            case "puntReturns": { s.prYds += num(v("puntReturnYards")); s.retTD += num(v("puntReturnTouchdowns")); tdef[team].prYds += num(v("puntReturnYards")); tdef[team].retTD += num(v("puntReturnTouchdowns")); break; }
            case "kicking": { const xp = String(v("extraPointsMade/extraPointAttempts") || "0/0").split("/"); s.xpMade += num(xp[0]); s.xpAtt += num(xp[1]); break; }
            case "defensive": { tdef[team].sacks += num(v("sacks")); break; }
            case "interceptions": { tdef[team].ints += num(v("interceptions")); break; }
          }
        });
      });
    });
    // team stats: yards allowed, fumbles recovered (= opponent fumbles lost), defensive TDs
    (sum.boxscore && sum.boxscore.teams || []).forEach(tt => {
      const team = tt.team.abbreviation, o = teams[team] && teams[team].opp; if (!o) return;
      const st = Object.fromEntries((tt.statistics || []).map(x => [x.name, x.displayValue]));
      tdef[o].ya = num(st.totalYards);
      tdef[o].fumRec = num(st.fumblesLost);
      tdef[team].td += num(st.defensiveTouchdowns);
    });
    // play by play: 40+ yard bonuses, field goal yards, two-point conversions, safeties, blocked kicks
    const plays = [];
    ((sum.drives && sum.drives.previous) || []).forEach(dr => (dr.plays || []).forEach(pl => plays.push(pl)));
    if (sum.drives && sum.drives.current && sum.drives.current.plays) sum.drives.current.plays.forEach(pl => plays.push(pl));
    const idTeam = Object.fromEntries(Object.entries(teams).map(([a, t]) => [t.id, a]));
    const find = (team, tok) => { const arr = byTeamAkey[team + "|" + tokKey(tok)]; return arr && arr[0]; };
    const findAny = tok => { for (const t of ab) { const f = find(t, tok); if (f) return f; } return null; };
    const seen = new Set();
    plays.forEach(pl => {
      if (!pl || seen.has(pl.id)) return; seen.add(pl.id);
      const text = String(pl.text || ""), type = String(pl.type && pl.type.text || ""), yd = num(pl.statYardage);
      if (/NULLIFIED|No Play/i.test(text)) return;
      const off = pl.start && pl.start.team && idTeam[pl.start.team.id];
      const two = text.split(/TWO-POINT CONVERSION ATTEMPT\.?/i);
      if (two.length > 1 && /ATTEMPT SUCCEEDS/i.test(two[1])) {
        const t2 = two[1], m = t2.match(new RegExp(NAME + " pass .*?to " + NAME));
        if (m) { const a = findAny(m[1]), b = findAny(m[2]); if (a) a.s.twoPt++; if (b) b.s.twoPt++; }
        else { const r = t2.match(new RegExp(NAME)); const a = r && findAny(r[1]); if (a) a.s.twoPt++; }
      }
      const main = two[0];
      const fg = main.match(new RegExp(NAME + " (\\d+) yard field goal is GOOD", "i"));
      if (fg) { const k = findAny(fg[1]); if (k) k.s.fgYds += num(fg[2]); return; }
      if (/safety/i.test(type)) { const t = off ? teams[off].opp : null; if (t && tdef[t]) tdef[t].safety++; return; }
      if (/blocked/i.test(type) && off && teams[off] && tdef[teams[off].opp]) tdef[teams[off].opp].blk++;
      const td = /TOUCHDOWN/.test(main) && !/FUMBLES/.test(main.split("TOUCHDOWN")[0]);
      if (!/INTERCEPTED|incomplete|sacked/i.test(main)) {
        const pm = main.match(new RegExp(NAME + " pass [^.]*?to " + NAME + "[^.]*? for (\\d+) yards"));
        if (pm) { if (num(pm[3]) >= 40) { const a = findAny(pm[1]), b = findAny(pm[2]); if (a) { a.s.c40++; if (td) a.s.c40TD++; } if (b) { b.s.rec40++; if (td) b.s.rec40TD++; } } return; }
      }
      const rm = main.match(new RegExp(NAME + " (?:up the middle|left|right|scrambles|rushes|kneels|reverse|pushed)[^.]*? for (\\d+) yards"));
      if (rm && num(rm[2]) >= 40 && !/punts|kicks/i.test(main)) { const a = findAny(rm[1]); if (a) { a.s.r40++; if (td) a.s.r40TD++; } }
    });
    // points allowed: opponent's score minus points from return/defensive TDs and safeties scored against this offense
    ab.forEach(t => { const o = teams[t].opp; tdef[t].pa = teams[o].score - 6 * (tdef[o].td + tdef[o].retTD) - 2 * tdef[o].safety; if (tdef[t].pa < 0) tdef[t].pa = 0; });
    return { players, tdef, teams };
  }

  // Which ESPN game each NFL team is in, plus status, for a given week.
  async function scoreboard(week) {
    const r = await fetch(BASE + "scoreboard?seasontype=2&week=" + week + "&dates=2026&t=" + Math.floor(Date.now() / 15000));
    const d = await r.json();
    return (d.events || []).map(e => ({
      id: e.id, date: e.date, state: e.status.type.state, detail: e.status.type.shortDetail, completed: e.status.type.completed,
      teams: e.competitions[0].competitors.map(c => ({ abbr: c.team.abbreviation, score: num(c.score) }))
    }));
  }
  const cache = {};
  async function summary(id, final) {
    if (final && cache[id]) return cache[id];
    const r = await fetch(BASE + "summary?event=" + id + "&t=" + Math.floor(Date.now() / 15000));
    const j = await r.json(); const g = parseGame(j);
    if (final) cache[id] = g;
    return g;
  }

  // Score a set of Yahoo players: [{id, name, pos, nfl}] -> {id: {pts, status, game}}
  async function scorePlayers(week, list) {
    const games = await scoreboard(week);
    const gameOf = {}; games.forEach(g => g.teams.forEach(t => gameOf[t.abbr] = g));
    const need = new Set(list.map(p => gameOf[espnTeam(p.nfl)]).filter(g => g && g.state !== "pre").map(g => g.id));
    const parsed = {};
    await Promise.all([...need].map(async id => { const g = games.find(x => x.id === id); try { parsed[id] = await summary(id, g.completed); } catch (e) { parsed[id] = null; } }));
    const out = {};
    list.forEach(p => {
      const team = espnTeam(p.nfl), g = gameOf[team];
      if (!g) { out[p.id] = { pts: 0, state: "none", detail: "No game" }; return; }
      const base = { state: g.state, detail: g.detail };
      const pg = parsed[g.id];
      if (g.state === "pre" || !pg) { out[p.id] = { ...base, pts: 0 }; return; }
      if (p.pos === "DEF") { const d = pg.tdef[team]; out[p.id] = { ...base, pts: d ? +defense(d).toFixed(2) : 0, line: d }; return; }
      const nk = norm(p.name);
      const pl = pg.players.find(x => x.team === team && norm(x.name) === nk);
      out[p.id] = { ...base, pts: pl ? +offense(pl.s).toFixed(2) : 0, line: pl ? pl.s : null };
    });
    return { games, players: out };
  }
  return { scorePlayers, scoreboard, parseGame, offense, defense, espnTeam, norm };
})();
