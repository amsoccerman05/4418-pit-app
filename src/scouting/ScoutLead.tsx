import { useId, useMemo, useState } from "react";
import type { DirectorySummary } from "./directory";
import type { Observation, Pick } from "./model";
import { strategyStations, type BriefMatch } from "./scout-lead";
import "./scout-lead.css";

type Props = {
  teams: DirectorySummary[];
  reports: Observation[];
  matches: BriefMatch[];
  picklist: Pick[];
  canManage: boolean;
  savePick: (p: Record<string, unknown>) => Promise<boolean>;
  openTeam: (team: number) => void;
  openPicklist: () => void;
  ownTeam?: number;
  /** An authenticated actor/event/demo partition, never shared across accounts. */
  draftScope?: string;
};
type Sort = "matches" | "fuel" | "auto" | "climbRate" | "team";
const stat = (n: number | null | undefined) => n == null ? "—" : n.toFixed(1);
const rate = (n: number | null | undefined) => n == null ? "—" : `${Math.round(n * 100)}%`;

export function ScoutLead({
  teams, reports, matches, picklist, canManage, savePick, openTeam, openPicklist,
  ownTeam = 4418, draftScope,
}: Props) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("matches");
  const [pickTeam, setPickTeam] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickNotice, setPickNotice] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [matchKey, setMatchKey] = useState("");
  const briefKey = draftScope ? `4418-scout-brief:${draftScope}` : null;
  const [briefs, setBriefs] = useState<Record<string, string>>(() => {
    if (!briefKey) return {};
    try {
      const stored = JSON.parse(sessionStorage.getItem(briefKey) || "{}");
      return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].length <= 2000,
      ));
    } catch {
      return {};
    }
  });
  const [copyNotice, setCopyNotice] = useState("");
  const [showBrief, setShowBrief] = useState(false);
  const briefId = useId();
  const selectedMatch = matches.find((m) => m.key === matchKey);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams
      .filter((t) => `${t.team} ${t.name || ""}`.toLowerCase().includes(q))
      .sort((a, b) => sort === "team" ? a.team - b.team :
        (b[sort] ?? -1) - (a[sort] ?? -1) || a.team - b.team);
  }, [teams, search, sort]);
  const picked = new Set(picklist.map((p) => p.team_number));
  const byTeam = new Map(teams.map((t) => [t.team, t]));
  const stations = selectedMatch ? strategyStations(selectedMatch, reports).map((station) => ({
    ...station,
    stats: station.team == null ? undefined : byTeam.get(station.team),
  })) : [];
  const buildBrief = () => {
    if (!selectedMatch) return "";
    return [
      `${selectedMatch.label} · Match strategy`,
      ...stations.map(({ label, team, stats, detail }) => [
        !team ? `${label}: team not published` :
          `${label}: ${team}${team === ownTeam ? " (our team)" : ""} · ${stats?.matches ?? 0} observed matches · Auto fuel ${stat(stats?.auto)} · Total fuel ${stat(stats?.fuel)} · Climb ${rate(stats?.climbRate)}`,
        detail,
      ].filter(Boolean).join(" · ")),
      "",
      briefs[matchKey] || "AUTO / roles / endgame: not set",
    ].join("\n");
  };
  return (
    <div className="scout-lead-workspace">
      <section className="card">
        <div className="scout-toolbar">
          <div>
            <h3>Scout lead</h3>
            <p>Review team evidence, build a match brief, and update the shared picklist.</p>
          </div>
          <button className="secondary" onClick={openPicklist}>Open shared picklist ({picklist.length})</button>
        </div>
        <div className="scout-lead-counts">
          <span><strong>{teams.filter(t => t.matches > 0).length}/{teams.length}</strong> teams with match data</span>
          <span><strong>{reports.filter(r => r.kind === "match").length}</strong> match reports</span>
          <span><strong>{reports.filter(r => r.kind === "pit").length}</strong> pit reports</span>
        </div>
      </section>
      <section className="card">
        <h3>Match strategy</h3>
        <label>Match lineup
          <select value={matchKey} onChange={(e) => {
            setMatchKey(e.target.value);
            setCopyNotice("");
            setShowBrief(false);
          }}>
            <option value="">Choose a match</option>
            {matches.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
        {!matches.length && <p>No match lineups are loaded. Select the active event or refresh its schedule.</p>}
        {selectedMatch && <>
          <div className="scout-lead-stations">
            {stations.map(({ label, team, stats, detail }) =>
              <div key={label}>
                <strong>{label} · {team ? `Team ${team}${team === ownTeam ? " (us)" : ""}` : "Team unknown"}</strong>
                <small>{stats?.matches ? `${stats.matches} observed matches · ${stat(stats.auto)} avg auto fuel · ${rate(stats.climbRate)} climb` : "No synced match evidence"}</small>
                {detail && <small>{detail}</small>}
                {team && <button onClick={() => openTeam(team)}>Reports for {team}</button>}
              </div>,
            )}
          </div>
          <label>Strategy notes: auto, roles, and endgame
            <textarea maxLength={2000} value={briefs[matchKey] ?? ""} onChange={e => {
              const value = e.target.value;
              const next = { ...briefs, [matchKey]: value };
              setBriefs(next);
              if (briefKey) {
                try {
                  sessionStorage.setItem(briefKey, JSON.stringify(next));
                } catch {
                  // Notes can still be copied if browser storage is unavailable.
                }
              }
              setCopyNotice("");
            }} />
          </label>
          <small>Notes stay in this browser tab. Copy the brief to share it. Do not include personal information.</small>
          <div className="scout-lead-actions">
            <button className="primary" onClick={async () => {
              try {
                await navigator.clipboard.writeText(buildBrief());
                setCopyNotice("Match brief copied.");
              } catch {
                setShowBrief(true);
                setCopyNotice("Clipboard unavailable. Select and copy the brief below.");
              }
            }}>Copy match brief</button>
            <button className="secondary" aria-expanded={showBrief} onClick={() => setShowBrief(v => !v)}>{showBrief ? "Hide brief" : "Preview brief"}</button>
          </div>
          {copyNotice && <p role="status">{copyNotice}</p>}
          {showBrief && <div><label htmlFor={briefId}>Match brief</label><textarea id={briefId} readOnly rows={10} value={buildBrief()} /></div>}
        </>}
      </section>
      <section className="card">
        <h3>Event evidence</h3>
        <p>Ranks are decided by the scouting lead. Fuel is observed, not official scoring; dashes mean no evidence.</p>
        <div className="scout-form-grid">
          <label>Find team<input value={search} type="search" onChange={e => { setSearch(e.target.value); setShowAll(false); }} placeholder="Team number or name" /></label>
          <label>Sort teams
            <select value={sort} onChange={e => { setSort(e.target.value as Sort); setShowAll(false); }}>
              <option value="matches">Observed matches</option>
              <option value="fuel">Average total fuel</option>
              <option value="auto">Average auto fuel</option>
              <option value="climbRate">Climb rate</option>
              <option value="team">Team number</option>
            </select>
          </label>
        </div>
        {pickTeam !== null && (
          <form className="scout-lead-pick" key={pickTeam} onSubmit={async e => {
            e.preventDefault();
            if (!canManage || saving || picked.has(pickTeam)) return;
            const f = new FormData(e.currentTarget);
            setSaving(true);
            setPickNotice("");
            try {
              if (await savePick({ version: 0, team_number: pickTeam, rank: Number(f.get("rank")), status: "available", notes: f.get("notes") })) {
                setPickNotice(`Team ${pickTeam} added to the shared picklist.`);
                setPickTeam(null);
              }
            } finally {
              setSaving(false);
            }
          }}>
            <h4>Add team {pickTeam} to the shared picklist</h4>
            <div className="scout-form-grid">
              <label>Pick rank<input name="rank" type="number" min={1} max={999} required defaultValue={Math.min(999, Math.max(0, ...picklist.map(p => p.rank)) + 1)} /></label>
              <label>Pick notes<textarea name="notes" maxLength={2000} /></label>
            </div>
            <div className="scout-lead-actions">
              <button className="primary" disabled={!canManage || saving || picked.has(pickTeam)}>Save pick</button>
              <button type="button" disabled={saving} onClick={() => setPickTeam(null)}>Cancel</button>
            </div>
          </form>
        )}
        {pickNotice && <p role="status">{pickNotice}</p>}
        {rows.length > 0 ? <div className="scout-table-wrap">
          <table>
            <caption>Synced match evidence by team</caption>
            <thead><tr>
              <th scope="col">Team</th>
              <th scope="col">Matches</th>
              <th scope="col">Avg auto fuel</th>
              <th scope="col">Avg total fuel</th>
              <th scope="col">Climb</th>
              <th scope="col">Review / pick</th>
            </tr></thead>
            <tbody>{rows.slice(0, showAll ? undefined : 15).map(t => (
              <tr key={t.team}>
                <th scope="row">{t.team}{t.name && <small>{t.name}</small>}</th>
                <td>{t.matches}</td>
                <td>{stat(t.auto)}<small>{t.autoMatches} samples</small></td>
                <td>{stat(t.fuel)}<small>{t.fuelMatches} samples</small></td>
                <td>{rate(t.climbRate)}</td>
                <td><div className="scout-lead-actions">
                  <button onClick={() => openTeam(t.team)} aria-label={`Reports for team ${t.team}`}>Reports</button>
                  {picked.has(t.team) ? <span>On picklist</span> :
                    canManage && <button disabled={saving} onClick={() => { setPickNotice(""); setPickTeam(t.team); }} aria-label={`Add team ${t.team} to picklist`}>Add to picklist</button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p>{search ? "No matching teams." : "No teams or synced reports available yet."}</p>}
        {rows.length > 15 && <button onClick={() => setShowAll(v => !v)}>{showAll ? "Show first 15 teams" : `Show all ${rows.length} teams`}</button>}
      </section>
    </div>
  );
}
