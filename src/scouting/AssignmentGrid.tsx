import { useState } from "react";
import type { EventMatch } from "../competition/service";
import { canWork, type Profile } from "../model";
import type { Assignment, Observation } from "./model";
import { driverStations, isStationAssignment, stationKey, stationLabel, stationTeam } from "./stations";
import { scoutingMatchKey, stationCoverage } from "./coverage";

type Props = {
  matches: EventMatch[];
  assignments: Assignment[];
  reports: Observation[];
  profiles: Profile[];
  canManage: boolean;
  disabled: boolean;
  save: (data: Record<string, unknown>) => Promise<boolean>;
};
type Change = { target: Assignment | undefined; assignee: string | null };

export function AssignmentGrid({ matches, assignments, reports, profiles, canManage, disabled, save }: Props) {
  const [pending, setPending] = useState<Record<string, Record<string, Change>>>({});
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const scouts = profiles.filter(canWork).sort((a, b) => a.display_name.localeCompare(b.display_name));
  const shown = (includeCompleted ? matches : matches.filter((m) => !m.completed)).slice(0, includeCompleted ? undefined : 8);
  const cells = (m: EventMatch) => driverStations.map((station) => {
    const c = stationCoverage(m, station, assignments, reports);
    const key = stationKey(station);
    const proposed = pending[m.key]?.[key];
    return { ...c, station, key, assignee: proposed ? proposed.assignee : c.assignee };
  });
  const stage = (m: EventMatch, changes: Record<string, Change>) =>
    setPending((p) => ({ ...p, [m.key]: { ...p[m.key], ...changes } }));
  const clear = (m: EventMatch, key?: string) =>
    setPending((p) => {
      const next = { ...p, [m.key]: { ...p[m.key] } };
      if (key) delete next[m.key][key];
      else delete next[m.key];
      return next;
    });
  return (
    <section className="card">
      <div className="scout-toolbar"><h3>Match assignments</h3>
        <label className="scout-choice"><input type="checkbox" checked={includeCompleted} onChange={(e) => setIncludeCompleted(e.target.checked)} /> Show all matches</label>
      </div>
      <p>Standing station assignments apply by default. Changes in a match apply only to that match.</p>
      {notice && <p role="status">{notice}</p>}
      {!shown.length && <p>No upcoming published lineups. Assign standing stations below for manual practices, or show completed matches to review coverage.</p>}
      {!!shown.length && <div className="scout-table-wrap">
        <table className="scout-assignment-grid">
          <thead><tr><th scope="col">Match</th>{driverStations.map((s) => <th scope="col" key={stationKey(s)}>{stationLabel(s)}</th>)}{canManage && <th scope="col">Lineup</th>}</tr></thead>
          <tbody>{shown.map((m, index) => {
            const row = cells(m);
            const edited = Object.keys(pending[m.key] || {}).length;
            const duplicates = row.some((a, i) => a.assignee && row.slice(i + 1).some((b) => b.assignee === a.assignee));
            const coverage = row.filter((c) => c.reported).length;
            return <tr key={m.key}>
              <th scope="row">{m.label}<small>{coverage}/6 reports in</small>{duplicates && <small className="connection-stale">Scout assigned twice</small>}</th>
              {row.map((c) => <td key={c.key}>
                <span className="scout-grid-mobile-label">{stationLabel(c.station)}</span>
                <strong>{c.team ? `Team ${c.team}` : "Team not posted"}</strong>
                {canManage && c.team ? <select aria-label={`${m.label} ${stationLabel(c.station)} scout`}
                  disabled={disabled || saving}
                  value={c.assignee || ""}
                  onChange={(e) => stage(m, { [c.key]: { target: pending[m.key]?.[c.key]?.target ?? c.override, assignee: e.target.value || null } })}>
                  <option value="">Unassigned</option>
                  {c.assignee && !scouts.some((p) => p.id === c.assignee) && <option value={c.assignee}>Unavailable scout</option>}
                  {scouts.map((p) => <option value={p.id} key={p.id}>{p.display_name}</option>)}
                </select> : <small>{scouts.find((p) => p.id === c.assignee)?.display_name || (c.assignee ? "Assigned" : "Unassigned")}</small>}
                {canManage && c.team && c.assignee && <small className="scout-grid-assignee" aria-hidden="true">{scouts.find((p) => p.id === c.assignee)?.display_name || "Unavailable scout"}</small>}
                <small className={`scout-grid-coverage scout-coverage-${c.reported ? "complete" : c.assignee ? "awaiting" : "unassigned"}`}>{c.reported ? "Report in" : c.assignee ? "No report yet" : "Unassigned"}</small>
              </td>)}
              {canManage && <td className="scout-lineup-actions">
                {index > 0 && <button className="secondary" disabled={disabled || saving} onClick={() => {
                  const last = cells(shown[index - 1]);
                  stage(m, Object.fromEntries(row.flatMap((c, i) => c.team && c.assignee !== last[i].assignee
                    ? [[c.key, { target: pending[m.key]?.[c.key]?.target ?? c.override, assignee: last[i].assignee }]] : [])));
                }}>Copy previous</button>}
                {edited > 0 && <>
                  <button className="primary" disabled={disabled || saving || duplicates} onClick={async () => {
                    setSaving(true); setNotice("");
                    try {
                      for (const c of row) {
                        const change = pending[m.key]?.[c.key];
                        if (!change || !c.team) continue;
                        const ok = await save({
                          id: change.target?.id, kind: "match", team_number: c.team,
                          match_key: scoutingMatchKey(m.key), assignee_id: change.assignee,
                          version: change.target?.version || 0, notes: change.target?.notes || "",
                        });
                        if (!ok) { setNotice("Stopped saving. Any confirmed changes were kept; refresh and review the rest."); return; }
                        clear(m, c.key);
                      }
                      setNotice(`${m.label} lineup saved.`);
                    } finally { setSaving(false); }
                  }}>Save lineup</button>
                  <button className="secondary" disabled={saving} onClick={() => clear(m)}>Discard edits</button>
                </>}
              </td>}
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </section>
  );
}
