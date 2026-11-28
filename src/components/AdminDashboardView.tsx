import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Users,
  Activity,
  FileCheck2,
  Database,
  RefreshCw,
  Loader2,
  MessageSquare,
  Globe,
} from 'lucide-react';
import {
  CitizenSessionRecord,
  DraftApplicationRecord,
  LiveServerStats,
  SchemeRecord,
  UserActivityRecord,
} from '../types/sarkari';
import {
  subscribeAllApplicationsAdmin,
  subscribeAllSessionsAdmin,
  subscribeAllUserActivity,
} from '../lib/firestoreService';

interface AdminDashboardViewProps {
  user: User;
  schemes: SchemeRecord[];
  onSeedCatalog: () => Promise<void>;
}

const EVENT_LABELS: Record<string, string> = {
  consult_text: 'Eligibility Check (Text)',
  consult_document: 'Document Photo Scan',
  voice_transcribe: 'Voice Query Transcription',
  audio_tts: 'Spoken Audio Playback',
  scheme_search: 'Live .gov.in Scheme Search',
};

const LANG_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  mr: 'Marathi',
};

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleDateString();
}

export function AdminDashboardView({
  user,
  schemes,
  onSeedCatalog,
}: AdminDashboardViewProps) {
  const [userActivities, setUserActivities] = useState<UserActivityRecord[]>([]);
  const [allSessions, setAllSessions] = useState<CitizenSessionRecord[]>([]);
  const [allApplications, setAllApplications] = useState<DraftApplicationRecord[]>([]);
  const [serverStats, setServerStats] = useState<LiveServerStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const fetchServerStats = useCallback(async () => {
    setLoadingStats(true);
    setErrorMsg(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await resp.json()) as LiveServerStats & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not load live server stats.');
      }
      setServerStats(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load usage metrics.');
    } finally {
      setLoadingStats(false);
    }
  }, [user]);

  useEffect(() => {
    const unsubUsers = subscribeAllUserActivity(
      (rows) => setUserActivities(rows),
      (err) => setErrorMsg(err.message)
    );
    const unsubSessions = subscribeAllSessionsAdmin(
      (rows) => setAllSessions(rows),
      (err) => setErrorMsg(err.message)
    );
    const unsubApps = subscribeAllApplicationsAdmin(
      (rows) => setAllApplications(rows),
      (err) => setErrorMsg(err.message)
    );

    fetchServerStats();
    const pollId = window.setInterval(() => {
      setNowTick(Date.now());
      fetchServerStats();
    }, 20000);

    return () => {
      unsubUsers();
      unsubSessions();
      unsubApps();
      window.clearInterval(pollId);
    };
  }, [fetchServerStats]);

  const ACTIVE_THRESHOLD_MS = 15 * 60 * 1000;
  const activeSignedInUsers = userActivities.filter(
    (u) => nowTick - toMillis(u.lastActiveAt) <= ACTIVE_THRESHOLD_MS
  ).length;

  const totalActiveNow = Math.max(
    activeSignedInUsers + (serverStats?.activeGuestsNow ?? 0),
    serverStats?.activeVisitorsNow ?? 0
  );

  const totalPeopleUsed =
    userActivities.length +
    Math.max(0, (serverStats?.totalUniqueVisitors ?? 0) - activeSignedInUsers);

  const totalQueriesRun = Math.max(
    serverStats?.totalConsultations ?? 0,
    allSessions.length,
    userActivities.reduce((acc, u) => acc + (u.consultationsCount || 0), 0)
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD5]">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#B45309] mb-1">
            Administrator Overview · {user.email}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2547]">
            Active Users &amp; Platform Usage
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {seeding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            {schemes.length === 0
              ? 'Seed 12 Schemes to Firestore'
              : `Sync Catalog (${schemes.length} in Firestore)`}
          </button>

          <button
            type="button"
            disabled={loadingStats}
            onClick={() => fetchServerStats()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-lg text-xs">
          {errorMsg}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5DFD5] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Active Users Right Now</span>
            <Activity className="w-4 h-4 text-[#1E7D4B]" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-[#0F2547]">
            {totalActiveNow}
          </div>
          <div className="text-xs text-[#475569] mt-1.5 font-mono-tabular">
            {activeSignedInUsers} signed-in · {serverStats?.activeGuestsNow ?? 0} guest online
          </div>
        </div>

        <div className="bg-white border border-[#E5DFD5] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Total People Used</span>
            <Users className="w-4 h-4 text-[#0F2547]" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-[#0F2547]">
            {totalPeopleUsed}
          </div>
          <div className="text-xs text-[#475569] mt-1.5 font-mono-tabular">
            {userActivities.length} signed-in accounts · {serverStats?.totalUniqueVisitors ?? 0}{' '}
            live sessions
          </div>
        </div>

        <div className="bg-white border border-[#E5DFD5] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Eligibility Checks Run</span>
            <MessageSquare className="w-4 h-4 text-[#E87722]" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-[#0F2547]">
            {totalQueriesRun}
          </div>
          <div className="text-xs text-[#475569] mt-1.5 font-mono-tabular">
            {serverStats?.documentScans ?? 0} photo scans · {serverStats?.voiceTranscriptions ?? 0}{' '}
            voice
          </div>
        </div>

        <div className="bg-white border border-[#E5DFD5] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Saved Draft Applications</span>
            <FileCheck2 className="w-4 h-4 text-[#1E7D4B]" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-[#0F2547]">
            {allApplications.length}
          </div>
          <div className="text-xs text-[#475569] mt-1.5 font-mono-tabular">
            {allSessions.length} saved sessions · {schemes.length} DB schemes
          </div>
        </div>
      </div>

      {/* Feature & Language Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F2547]">
              Signed-In Users Activity (Firestore)
            </h3>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {userActivities.length} total
            </span>
          </div>

          {userActivities.length === 0 ? (
            <p className="text-xs text-[#64748B] py-6 text-center">
              No signed-in user records yet. Users appear here automatically as soon as they sign in
              or run a scheme check.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD5] text-[#64748B]">
                    <th className="py-2.5 pr-4 font-medium">User</th>
                    <th className="py-2.5 px-3 font-medium">Language</th>
                    <th className="py-2.5 px-3 font-medium text-right">Checks</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Last Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EDE6]">
                  {userActivities.map((row) => {
                    const lastMs = toMillis(row.lastActiveAt);
                    const isOnline = nowTick - lastMs <= ACTIVE_THRESHOLD_MS;
                    return (
                      <tr key={row.userId} className="hover:bg-[#FAF8F5]">
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-[#0F2547] truncate max-w-[180px]">
                            {row.displayName}
                          </div>
                          <div className="text-[#64748B] truncate max-w-[200px]">{row.email}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#334155]">
                          {LANG_LABELS[row.language] ?? row.language}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#0F2547]">
                          {row.consultationsCount}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-medium ${
                              isOnline ? 'text-[#1E7D4B]' : 'text-[#64748B]'
                            }`}
                          >
                            {isOnline ? 'Active' : 'Offline'}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono-tabular text-[#64748B] whitespace-nowrap">
                          {formatRelativeTime(lastMs)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#0F2547] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0F2547]" />
              Language &amp; Feature Usage
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {(['en', 'hi', 'ta', 'mr'] as const).map((code) => (
                <div
                  key={code}
                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#FAF8F5] border border-[#EAE4DA]"
                >
                  <span className="text-[#475569]">{LANG_LABELS[code]}</span>
                  <span className="font-mono-tabular font-semibold text-[#0F2547]">
                    {serverStats?.byLanguage?.[code] ?? 0}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#F1EDE6] grid grid-cols-2 gap-3 text-xs text-[#475569]">
              <div className="flex items-center justify-between">
                <span>Audio Playbacks</span>
                <span className="font-mono-tabular font-semibold text-[#0F2547]">
                  {serverStats?.audioPlaybacks ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Live .gov.in Searches</span>
                <span className="font-mono-tabular font-semibold text-[#0F2547]">
                  {serverStats?.schemeSearches ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F2547]">
                Recent Live Usage (Public &amp; Signed-In)
              </h3>
              <span className="font-mono-tabular text-xs text-[#64748B]">
                {serverStats?.recentEvents?.length ?? 0}
              </span>
            </div>

            {!serverStats || serverStats.recentEvents.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center">
                No live consultations recorded since the server started.
              </p>
            ) : (
              <div className="divide-y divide-[#F1EDE6] max-h-64 overflow-y-auto">
                {serverStats.recentEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#0F2547] truncate">
                        {EVENT_LABELS[ev.type] ?? ev.type}
                      </div>
                      <div className="text-[#64748B]">
                        {LANG_LABELS[ev.language] ?? ev.language} · Visitor{' '}
                        <span className="font-mono-tabular">{ev.visitorKey}</span>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[#64748B] whitespace-nowrap shrink-0">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Citizen User Data: Recent Consultations & Saved Draft Applications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F2547]">
              Recent User Consultations (Firestore)
            </h3>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {allSessions.length} saved
            </span>
          </div>

          {allSessions.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              No saved citizen consultations yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F1EDE6] max-h-72 overflow-y-auto">
              {allSessions.slice(0, 15).map((sess) => (
                <div key={sess.sessionId} className="py-3 first:pt-0 last:pb-0 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#0F2547] truncate">{sess.title}</span>
                    <span className="font-mono-tabular text-[#64748B] whitespace-nowrap shrink-0">
                      {formatRelativeTime(toMillis(sess.createdAt))}
                    </span>
                  </div>
                  <div className="text-[#475569] line-clamp-2">{sess.lastQuery}</div>
                  <div className="text-[#64748B] font-mono-tabular">
                    {LANG_LABELS[sess.language] ?? sess.language} · {sess.matchedSchemeIds.length}{' '}
                    matched scheme(s)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F2547]">
              Saved Draft Applications (Firestore)
            </h3>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {allApplications.length} drafts
            </span>
          </div>

          {allApplications.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              No saved draft applications yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F1EDE6] max-h-72 overflow-y-auto">
              {allApplications.slice(0, 15).map((app) => (
                <div key={app.applicationId} className="py-3 first:pt-0 last:pb-0 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#0F2547] truncate">{app.schemeName}</span>
                    <span className="capitalize font-medium text-[#1E7D4B] shrink-0">
                      {app.status}
                    </span>
                  </div>
                  <div className="text-[#475569]">
                    {app.applicantName} · {app.state}
                    {app.district ? `, ${app.district}` : ''}
                  </div>
                  <div className="text-[#64748B] font-mono-tabular">
                    Income: ₹{app.annualIncomeInr.toLocaleString('en-IN')} ·{' '}
                    {LANG_LABELS[app.language] ?? app.language} ·{' '}
                    {formatRelativeTime(toMillis(app.updatedAt || app.createdAt))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
