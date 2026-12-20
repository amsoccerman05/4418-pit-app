import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canWork, type Profile } from "../model";
import { scopedPitRpc, type PitScope } from "../pit-rpc";
import {
  accessFailure,
  offlineNow,
  PRIVATE_SNAPSHOT_MAX_AGE_MS,
} from "../connection";
import {
  createScoutingStore,
  type ScoutingDraftPayload,
  type ScoutingReadIssue,
  type StoredScoutingDraft,
  type ScoutingOutboxRecord,
} from "./storage";
import { validateReport, type Payload, type ScoutingContext } from "./model";

import { validAssignment } from "./stations";

const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : String(
        (error as { message?: string } | null)?.message ||
          "Scouting request failed.",
      );
const activeScout = canWork;
const readyToUpload = (record: ScoutingOutboxRecord, queuedOnly: boolean) =>
  record.status === "queued" ||
  (record.status === "error" &&
    (!queuedOnly || (record.retryAt !== null && record.retryAt <= Date.now())));

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Do not render a cross-event or malformed response as trusted team data. */
function checkedContext(value: unknown, eventId: string): ScoutingContext {
  if (!value || typeof value !== "object")
    throw new Error("Unexpected scouting response. Refresh to try again.");
  const result = value as ScoutingContext;
  if (
    typeof result.can_scout !== "boolean" ||
    typeof result.can_manage !== "boolean" ||
    !Array.isArray(result.observations) ||
    !Array.isArray(result.assignments) ||
    !Array.isArray(result.picklist)
  )
    throw new Error("Unexpected scouting response. Refresh to try again.");
  for (const record of [
    ...result.observations,
    ...result.assignments,
    ...result.picklist,
  ]) {
    if (
      !record ||
      record.event_id !== eventId ||
      typeof record.id !== "string" ||
      !uuid.test(record.id)
    )
      throw new Error(
        "Scouting event changed or returned invalid records. Refresh to try again.",
      );
  }
  for (const assignment of result.assignments)
    if (!validAssignment(assignment))
      throw new Error("Unexpected scouting assignment. Refresh to try again.");
  for (const pick of result.picklist)
    if (
      !Number.isInteger(pick.team_number) ||
      pick.team_number < 1 ||
      pick.team_number > 99999
    )
      throw new Error("Unexpected scouting pick. Refresh to try again.");
  for (const report of result.observations) {
    validateReport(report);
    if (
      typeof report.created_at !== "string" ||
      !Number.isFinite(Date.parse(report.created_at)) ||
      typeof report.created_by !== "string"
    )
      throw new Error("Unexpected scouting report. Refresh to try again.");
  }
  return result;
}

type View = { key: string; signal: AbortSignal };
type ScopedError = { view: View; message: string } | null;
type ReadRequest = {
  view: View;
  controller: AbortController;
  promise: Promise<boolean> | null;
  reviewed: boolean;
};
type Operation = { view: View };

export function useScouting(
  profile: Profile,
  eventId: string,
  demo: boolean,
  scope: PitScope,
  onAccessFailure: () => void,
) {
  const key = JSON.stringify([demo, profile.id, eventId]);
  const view = useMemo<View>(
    () => ({ key, signal: scope.signal }),
    [key, scope.signal],
  );
  const current = useRef(view);
  current.current = view;
  const latest = useRef({ profile, scope, onAccessFailure });
  latest.current = { profile, scope, onAccessFailure };
  const mounted = useRef(true);
  const denied = useRef<View | null>(null);
  const inflight = useRef<ReadRequest | null>(null);
  const lastReadAttempt = useRef<{ view: View; at: number } | null>(null);
  const operation = useRef<Operation | null>(null);
  const drainRequested = useRef<{ view: View; queuedOnly: boolean } | null>(null);
  const automaticSync = useRef<((queuedOnly?: boolean) => Promise<void>) | null>(
    null,
  );
  const interruptedRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [revision, bump] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [readError, setReadError] = useState<ScopedError>(null);
  const [reading, setReading] = useState<ReadRequest | null>(null);
  const [writeError, setWriteError] = useState<ScopedError>(null);
  const [uncertain, setUncertain] = useState<View | null>(null);
  const [working, setWorking] = useState<Operation | null>(null);
  const [online, setOnline] = useState(!offlineNow());
  const [snapshot, setSnapshot] = useState<{
    view: View;
    value: ScoutingContext;
    at: number;
  } | null>(null);
  const storeResult = useMemo(() => {
    try {
      return {
        store: createScoutingStore(
          localStorage,
          { actorId: profile.id, eventId, demo },
          { validateReport },
        ),
        error: "",
      };
    } catch (error) {
      return { store: null, error: message(error) };
    }
  }, [key]);
  const store = storeResult.store;
  const live = () =>
    mounted.current &&
    current.current === view &&
    denied.current !== view &&
    latest.current.profile.active &&
    latest.current.scope.actorId === profile.id &&
    !view.signal.aborted &&
    latest.current.scope.isCurrent();
  const mayScout = () => live() && activeScout(latest.current.profile);
  const scoped = (signal = scope.signal, canWrite?: () => boolean): PitScope => ({
    actorId: profile.id,
    signal,
    isCurrent: () => live() && (!canWrite || canWrite()),
  });
  const revoke = () => {
    denied.current = view;
    setSnapshot(null);
    bump((value) => value + 1);
    latest.current.onAccessFailure();
  };
  const refresh = useCallback(
    async (reviewed = true, supersede = false): Promise<boolean> => {
      // Refresh is read-only. Only reviewed reports in the outbox can upload.
      if (!eventId || demo || !live()) return false;
      if (offlineNow()) {
        setReadError({
          view,
          message: "Offline. Showing last loaded team scouting data.",
        });
        return false;
      }
      if (inflight.current?.view === view && !supersede) {
        if (reviewed) inflight.current.reviewed = true;
        return inflight.current.promise || false;
      }
      inflight.current?.controller.abort();
      const request: ReadRequest = {
        view,
        controller: new AbortController(),
        promise: null,
        reviewed,
      };
      inflight.current = request;
      lastReadAttempt.current = { view, at: Date.now() };
      setReading(request);
      const cancel = () => request.controller.abort();
      scope.signal.addEventListener("abort", cancel, { once: true });
      const valid = () =>
        live() &&
        inflight.current === request &&
        !request.controller.signal.aborted;
      request.promise = (async () => {
        try {
          const { data, error } = await scopedPitRpc(
            "pit_scouting_context",
            { event_id: eventId },
            scoped(request.controller.signal),
          );
          if (error) throw error;
          if (!valid()) return false;
          const value = checkedContext(data, eventId);
          const at = Date.now();
          setSnapshot({ view, value, at });
          setClock(at);
          setReadError(null);
          if (request.reviewed) {
            setWriteError(null);
            setUncertain(null);
          }
          return true;
        } catch (error) {
          if (valid()) {
            setReadError({ view, message: message(error) });
            if (accessFailure(error)) revoke();
          }
          return false;
        } finally {
          scope.signal.removeEventListener("abort", cancel);
          if (inflight.current === request) {
            inflight.current = null;
            if (mounted.current) setReading(null);
          }
        }
      })();
      return request.promise;
    },
    [view, eventId, demo],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      inflight.current?.controller.abort();
      inflight.current = null;
    };
  }, []);
  useEffect(() => {
    void refresh(false);
    void automaticSync.current?.();
    // Coalesce focus/visibility/timer bursts without adding background traffic.
    // Manual refresh always bypasses this freshness gate and joins an active read.
    const refreshIfDue = () => {
      setClock(Date.now());
      if (document.hidden || offlineNow()) return;
      const previous = lastReadAttempt.current;
      if (previous?.view === view && Date.now() - previous.at < 30_000) return;
      void refresh(false);
    };
    const resumed = () => {
      setOnline(!offlineNow());
      refreshIfDue();
      // Some devices resume without emitting an online event. Recover
      // reviewed, unsent work, but leave failed reports for a real reconnect
      // or explicit retry; focus changes should not hammer invalid reports.
      if (!document.hidden && !offlineNow()) void automaticSync.current?.(true);
    };
    const tick = setInterval(refreshIfDue, 30_000);
    const onlineChanged = () => {
      setOnline(!offlineNow());
      setClock(Date.now());
      if (!offlineNow()) {
        void refresh(false);
        void automaticSync.current?.();
      }
    };
    const changed = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key.startsWith(store?.storagePrefix || "4418:scouting:")
      )
        bump((value) => value + 1);
    };
    window.addEventListener("focus", resumed);
    document.addEventListener("visibilitychange", resumed);
    window.addEventListener("online", onlineChanged);
    window.addEventListener("offline", onlineChanged);
    window.addEventListener("storage", changed);
    return () => {
      clearInterval(tick);
      if (interruptedRetry.current !== null) {
        clearTimeout(interruptedRetry.current);
        interruptedRetry.current = null;
      }
      window.removeEventListener("focus", resumed);
      document.removeEventListener("visibilitychange", resumed);
      window.removeEventListener("online", onlineChanged);
      window.removeEventListener("offline", onlineChanged);
      window.removeEventListener("storage", changed);
      if (inflight.current?.view === view) {
        inflight.current.controller.abort();
        inflight.current = null;
      }
    };
  }, [refresh, store]);
  const safe = <T>(fn: () => T): T | null => {
    try {
      if (!mayScout())
        throw new Error("An active scouting account is required.");
      setWriteError(null);
      const result = fn();
      bump((value) => value + 1);
      return result;
    } catch (error) {
      if (current.current === view && mounted.current)
        setWriteError({ view, message: message(error) });
      return null;
    }
  };
  const saveDraft = (
    draft: ScoutingDraftPayload,
    expectedRevision?: string | null,
  ) =>
    safe(() => {
      if (!store)
        throw new Error(storeResult.error || "Local storage unavailable.");
      return store.saveDraft(draft, { expectedRevision });
    });
  const queue = (payload: Payload, draftId?: string) =>
    safe(() => {
      if (!store)
        throw new Error(storeResult.error || "Local storage unavailable.");
      return store.queueReport(payload, { draftId });
    });
  const begin = () => {
    if (operation.current?.view === view) return null;
    const job = { view };
    operation.current = job;
    setWorking(job);
    return job;
  };
  const finish = (job: Operation) => {
    if (operation.current === job) {
      operation.current = null;
      setWorking(null);
      const next = drainRequested.current;
      if (next?.view === view) {
        drainRequested.current = null;
        if (live())
          void Promise.resolve().then(() => {
            if (live()) void automaticSync.current?.(next.queuedOnly);
          });
      }
    }
    if (live()) bump((value) => value + 1);
  };
  const scheduleInterrupted = (records: ScoutingOutboxRecord[]) => {
    if (interruptedRetry.current !== null)
      clearTimeout(interruptedRetry.current);
    interruptedRetry.current = null;
    const times = records
      .filter(
        (record) => record.status === "syncing" && record.retryAt !== null,
      )
      .map((record) => record.retryAt!);
    if (times.length && live())
      interruptedRetry.current = setTimeout(
        () => {
          interruptedRetry.current = null;
          void automaticSync.current?.(true);
        },
        Math.max(1, Math.min(...times) - Date.now() + 10),
      );
  };
  const sync = async (automatic = false, queuedOnly = false) => {
    if (!store || !mayScout()) return;
    if (!demo && offlineNow()) {
      if (!automatic)
        setWriteError({
          view,
          message:
            "Offline. Submitted reports stay on this device and upload when reconnected.",
        });
      return;
    }
    try {
      const records = store.listOutbox();
      scheduleInterrupted(records);
      if (!records.some((record) => readyToUpload(record, queuedOnly))) return;
    } catch (error) {
      if (live()) setWriteError({ view, message: message(error) });
      return;
    }
    const job = begin();
    if (!job) {
      const requested = drainRequested.current;
      drainRequested.current = {
        view,
        queuedOnly:
          queuedOnly && (requested?.view !== view || requested.queuedOnly),
      };
      return;
    }
    setWriteError(null);
    try {
      const summary = await store.syncReports(
        async (payload) => {
          if (!mayScout())
            throw new Error("Account changed; report retained on this device.");
          if (demo) return { id: payload.id, status: "saved" as const };
          const { data, error } = await scopedPitRpc(
            "pit_scouting_submit",
            { p: payload },
            scoped(undefined, mayScout),
          );
          if (error) {
            if (accessFailure(error) && live()) revoke();
            throw error;
          }
          if (data !== payload.id)
            throw new Error(
              "Server did not confirm this report. Retry keeps the same report ID.",
            );
          return { id: data, status: "saved" as const };
        },
        {
          ids: queuedOnly
            ? store.listOutbox()
                .filter((record) => readyToUpload(record, true))
                .map((record) => record.payload.id)
            : undefined,
          shouldContinue: () => mayScout() && (demo || !offlineNow()),
          onChange: () => {
            if (live()) bump((value) => value + 1);
          },
        },
      );
      if (summary.synced > 0 && live()) await refresh(false, true);
    } catch (error) {
      if (live()) setWriteError({ view, message: message(error) });
    } finally {
      finish(job);
      if (automatic && live()) {
        try {
          scheduleInterrupted(store.listOutbox());
        } catch {
          /* the save error is already visible */
        }
      }
    }
  };
  automaticSync.current = (queuedOnly) => sync(true, queuedOnly);
  const fresh =
    snapshot?.view === view &&
    live() &&
    clock - snapshot.at <= PRIVATE_SNAPSHOT_MAX_AGE_MS &&
    clock >= snapshot.at - 60_000;
  const context = fresh ? snapshot.value : null;
  const currentContext = useRef(context);
  currentContext.current = context;
  const manage = async (
    action: string,
    payload: Record<string, unknown>,
  ): Promise<boolean> => {
    if (
      !live() ||
      !activeScout(latest.current.profile) ||
      !currentContext.current?.can_manage ||
      offlineNow() ||
      demo ||
      uncertain === view ||
      readError?.view === view
    )
      return false;
    const job = begin();
    if (!job) return false;
    setWriteError(null);
    // Management RPCs identify records by event and station or team target; id is a
    // reviewed-result check, not a supported request field.
    const { id: expectedId, ...fields } = payload;
    try {
      const { data, error } = await scopedPitRpc(
        "pit_scouting_manage",
        { action, p: { ...fields, event_id: eventId } },
        scoped(undefined, () => mayScout() && !!currentContext.current?.can_manage),
      );
      if (error) throw error;
      if (
        typeof data !== "string" ||
        !uuid.test(data) ||
        (expectedId && data !== expectedId)
      )
        throw new Error(
          "Management change was not confirmed. Refresh and review before trying again.",
        );
      if (!live()) return false;
      if (!(await refresh(false, true)) && live()) {
        setUncertain(view);
        setWriteError({
          view,
          message:
            "Your change was confirmed, but updated team data could not load. Refresh before editing again.",
        });
      }
      return live();
    } catch (error) {
      if (live()) {
        setWriteError({
          view,
          message: `${message(error)} Refresh and review before trying again.`,
        });
        setUncertain(view);
        if (accessFailure(error)) revoke();
      }
      return false;
    } finally {
      finish(job);
    }
  };
  const allowedLocal = live();
  const local = useMemo(() => {
    const result: {
      drafts: StoredScoutingDraft[];
      outbox: ScoutingOutboxRecord[];
      error: string;
      issues: ScoutingReadIssue[];
    } = { drafts: [], outbox: [], error: "", issues: [] };
    if (!store || !allowedLocal) return result;
    try {
      result.drafts = store.listDrafts();
    } catch (error) {
      result.error = message(error);
    }
    try {
      result.outbox = store.listOutbox();
    } catch (error) {
      result.error ||= message(error);
    }
    result.issues = store.getReadIssues();
    if (result.error && !result.issues.length)
      result.issues.push({ key: store.storagePrefix, message: result.error });
    return result;
  }, [store, revision, allowedLocal, clock]);
  const demoContext: ScoutingContext = {
    can_scout: mayScout(),
    can_manage: false,
    observations: local.outbox
      .filter((report) => report.status === "synced")
      .map((report) => ({
        ...report.payload,
        created_by: profile.id,
        created_at: new Date(report.syncedAt ?? report.updatedAt).toISOString(),
      })),
    assignments: [],
    picklist: [],
  };
  const expired = snapshot?.view === view && !fresh && live();
  return {
    store: allowedLocal ? store : null,
    drafts: local.drafts,
    outbox: local.outbox,
    queueStatus: local.outbox.reduce(
      (counts, record) => {
        counts[record.status === "error" ? "retry" : record.status]++;
        return counts;
      },
      { queued: 0, syncing: 0, retry: 0, synced: 0 },
    ),
    context: demo && allowedLocal ? demoContext : context,
    updatedAt: fresh ? snapshot.at : null,
    refreshing: reading?.view === view,
    readError: expired
      ? "Team scouting snapshot expired."
      : readError?.view === view
        ? readError.message
        : "",
    error:
      (writeError?.view === view ? writeError.message : "") ||
      local.error ||
      storeResult.error ||
      (expired
        ? "Team scouting snapshot expired. Reconnect to refresh team data; your own device records are retained."
        : "") ||
      (readError?.view === view ? readError.message : ""),
    busy: working?.view === view,
    online,
    saveDraft,
    queue,
    sync,
    refresh,
    manage,
    canScout: mayScout(),
    managementReady:
      uncertain !== view && readError?.view !== view && !!context,
    storageIssues: local.issues,
    changed: () => bump((value) => value + 1),
    clearError: () => {
      setWriteError(null);
      setReadError(null);
    },
  };
}
