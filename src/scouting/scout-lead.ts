import type { Observation } from "./model";
import { scoutingMatchKey } from "./coverage";
import { driverStation, driverStations, stationKey, stationLabel, stationTeam } from "./stations";

export type BriefMatch = { key: string; label: string; red: string[]; blue: string[] };

/** Scheduled lineups outrank a scout's entry. A missing lineup can use an
 * unambiguous report only if its recorded station is known. */
export function strategyStations(match: BriefMatch, reports: Observation[]) {
  const matchReports = reports.filter((r) =>
    r.kind === "match" && r.match_key === scoutingMatchKey(match.key));
  return driverStations.map((station) => {
    const scheduled = stationTeam(match, station);
    const observed = new Set(matchReports.flatMap((report) => {
      const recorded = driverStation(report.data);
      return recorded && stationKey(recorded) === stationKey(station) ? [report.team_number] : [];
    }));
    const conflict = observed.size > 1 || (scheduled !== null && [...observed].some(team => team !== scheduled));
    const team = scheduled ?? (observed.size === 1 ? [...observed][0] : null);
    return {
      label: stationLabel(station),
      team,
      detail: conflict ? "Conflicting reports; verify lineup" :
        scheduled === null && team !== null ? "From scouting reports; verify lineup" : "",
    };
  });
}
