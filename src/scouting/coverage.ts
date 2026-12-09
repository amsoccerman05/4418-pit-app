import type { EventMatch } from "../competition/service";
import type { Assignment, Observation } from "./model";
import { driverStation, isStationAssignment, stationKey, stationTeam, type DriverStation } from "./stations";

export const scoutingMatchKey = (key: string) =>
  key.trim().toLowerCase().replace(/^[0-9]{4}[a-z0-9]+_/, "");

export function stationCoverage(match: EventMatch, station: DriverStation, assignments: Assignment[], reports: Observation[]) {
  const team = stationTeam(match, station);
  const key = scoutingMatchKey(match.key);
  const override = team ? assignments.find((a) => a.kind === "match" && a.match_key === key && a.team_number === team) : undefined;
  const standing = assignments.find((a) => isStationAssignment(a) && stationKey(a) === stationKey(station));
  const reported = reports.some((r) => {
    const recorded = driverStation(r.data);
    return r.kind === "match" && r.match_key === key && (team === null || r.team_number === team) &&
      (recorded ? stationKey(recorded) === stationKey(station) : team !== null);
  });
  return { team, override, assignee: (override || standing)?.assignee_id || null, reported };
}
