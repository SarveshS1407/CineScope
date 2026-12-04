import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileSearch,
  KeyRound,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {
  Cinema,
  IngestionSnapshot,
  Movie,
  ProviderConnectionState,
  Show,
} from '../../domain/types';
import { inspectProviderRecord } from '../../services/providers';
import { DistrictMcpStatusCard } from './DistrictMcpStatusCard';

interface DataAcquisitionDashboardProps {
  snapshot: IngestionSnapshot | null;
  movies?: Movie[];
  cinemas?: Cinema[];
  shows?: Show[];
  onTriggerSync: () => Promise<void>;
}

const STATE_STYLES: Record<ProviderConnectionState, string> = {
  LIVE: 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10',
  CACHED: 'text-sky-300 border-sky-500/35 bg-sky-500/10',
  SAMPLE_FALLBACK: 'text-[#E0C99D] border-[#C6A36A]/40 bg-[#C6A36A]/10',
  AWAITING_CREDENTIALS: 'text-amber-300 border-amber-500/35 bg-amber-500/10',
  AWAITING_AUTHORISATION: 'text-[#E0C99D] border-[#826747]/45 bg-[#211E1A]',
  DEGRADED: 'text-red-300 border-red-500/35 bg-red-500/10',
};

export const DataAcquisitionDashboard: React.FC<DataAcquisitionDashboardProps> = ({
  snapshot,
  movies = [],
  cinemas = [],
  shows = [],
  onTriggerSync,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Record provenance inspector
  const [inspectType, setInspectType] = useState<'show' | 'movie' | 'cinema'>('show');
  const [inspectId, setInspectId] = useState<string>('');
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectResult, setInspectResult] = useState<Record<string, unknown> | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      await onTriggerSync();
      setSyncMessage('Ingestion pipeline refresh completed. Provider states & timestamps updated.');
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Manual sync encountered an error.');
    } finally {
      setSyncing(false);
    }
  };

  const inspectOptions =
    inspectType === 'movie'
      ? movies.map((m) => ({ id: m.id, label: `${m.title} (${m.id})` }))
      : inspectType === 'cinema'
        ? cinemas.map((c) => ({ id: c.id, label: `${c.name} — ${c.city}` }))
        : shows.map((s) => {
            const mv = movies.find((m) => m.id === s.movieId);
            const cin = cinemas.find((c) => c.id === s.cinemaId);
            return {
              id: s.id,
              label: `${s.id}: ${mv?.title ?? s.movieId} · ${cin?.city ?? ''} · ${s.startTime} (${s.language})`,
            };
          });

  const resolvedInspectId =
    inspectId && inspectOptions.some((o) => o.id === inspectId)
      ? inspectId
      : (inspectOptions[0]?.id ?? '');

  const handleInspectRecord = async () => {
    if (!resolvedInspectId) return;
    setInspectLoading(true);
    setInspectError(null);
    try {
      const result = await inspectProviderRecord(inspectType, resolvedInspectId);
      setInspectResult(result);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to inspect record.');
    } finally {
      setInspectLoading(false);
    }
  };

  if (!snapshot) {
    return (
      <div className="p-6 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 text-sm text-zinc-500">
        Loading data acquisition telemetry…
      </div>
    );
  }

  return (
    <section className="space-y-5" aria-label="Data Acquisition Dashboard" data-testid="admin-data-dashboard">
      {/* Live District MCP Integration & Capability Registry (Separate from Commercial Partner REST) */}
      <DistrictMcpStatusCard />

      {/* Honest Fixture Mode Banner */}
      {snapshot.fixtureModeActive && (
        <div className="p-4 rounded-2xl bg-[#211E1A] border border-[#C6A36A]/45 text-xs text-[#E0C99D] flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#C6A36A] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-semibold text-[#F1E9DC]">
              Test Fixture Mode Active (BookMyShow & District Partner APIs Awaiting Authorisation)
            </div>
            <p className="text-[#E0C99D]/85 leading-relaxed">
              Neither BookMyShow (Bigtree Entertainment) nor District (Eternal Ltd / TicketNew) provides an open public developer API. Commercial B2B credentials are not configured in this environment, so CineScope transparently displays clearly labelled test fixtures instead of fabricating live ticketing claims.
            </p>
          </div>
        </div>
      )}

      {/* Summary Header Card */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A36A]">
              Live Cinema Data Pipeline · Admin Transparency
            </div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5 flex items-center gap-2">
              <Database className="w-5 h-5 text-[#C6A36A]" aria-hidden="true" />
              BookMyShow, District & TMDB Integration Status
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Real-time provenance, sync health, deduplication metrics, and city-by-city data coverage.
            </p>
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            data-testid="admin-sync-now-btn"
            className="min-h-[42px] px-4 rounded-xl bg-[#922E3A] hover:bg-[#A83745] disabled:opacity-60 text-[#F1E9DC] text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {syncing ? 'Syncing Providers…' : 'Run Sync Now'}
          </button>
        </div>

        {syncMessage && (
          <div className="text-xs px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#211E1A] border border-zinc-200 dark:border-[#C6A36A]/35 text-zinc-700 dark:text-[#E0C99D]">
            {syncMessage}
          </div>
        )}

        {/* KPI Totals */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 tabular-nums">
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Data State</div>
            <div className="font-mono text-xs font-semibold text-zinc-900 dark:text-[#E0C99D] mt-0.5">
              {snapshot.overallDataState}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Cities</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.citiesWithVenues}/{snapshot.totals.citiesSupported}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Movies</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.movies} ({snapshot.totals.liveMovies} live)
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Cinemas</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.cinemas}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Active Shows</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.shows}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Excluded/Canc.</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.cancelledShows}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1717] border border-zinc-200 dark:border-[#826747]/25">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Discrepancies</div>
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
              {snapshot.totals.discrepancyCount}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
            Last sync: {new Date(snapshot.lastSyncAt).toLocaleTimeString()}
          </span>
          <span>
            Next scheduled poll: {new Date(snapshot.nextScheduledSyncAt).toLocaleTimeString()} (runs: {snapshot.syncRunCount})
          </span>
          <span>Merged provider records: {snapshot.totals.deduplicatedRecords}</span>
        </div>
      </div>

      {/* Per-Provider Adapter Cards (BMS, District, TMDB, Venue Specs) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {snapshot.providers.map((provider) => {
          const badgeClass = STATE_STYLES[provider.connectionState];
          return (
            <article
              key={provider.id}
              className="p-5 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                    {provider.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{provider.role}</p>
                </div>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-1 rounded-md border shrink-0 ${badgeClass}`}
                >
                  {provider.connectionState.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="text-[11px] text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/20 rounded-xl p-3 space-y-1.5">
                <div>
                  <span className="text-zinc-500">Access model:</span> {provider.commercialAccessType}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Data state: <strong className="text-zinc-800 dark:text-[#E0C99D]">{provider.dataState}</strong>{' '}
                  · Sync: {provider.updateMechanism.replace(/_/g, ' ')}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Imported: {provider.recordsFetched.movies}M · {provider.recordsFetched.cinemas}C ·{' '}
                  {provider.recordsFetched.shows}S · {provider.recordsFetched.seatMaps} seat maps · Failed:{' '}
                  {provider.failedRequests}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  Rate limit: {provider.rateLimitStatus}
                </div>
              </div>

              {provider.authFailure && (
                <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Auth: {provider.authFailure}</span>
                </div>
              )}

              {provider.lastError && (
                <div className="p-2.5 rounded-lg bg-red-950/35 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{provider.lastError}</span>
                </div>
              )}

              {provider.missingFields.length > 0 && (
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Unavailable / unverified fields:
                  </span>{' '}
                  {provider.missingFields.join(', ')}
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-[#826747]/20">
                <div className="text-[11px] font-medium text-zinc-700 dark:text-[#E0C99D] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                  Required Server Env Vars: {provider.requiredEnvVars.join(', ')}
                </div>
                <ul className="space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {provider.integrationChecklist.map((step) => (
                    <li key={step} className="flex items-start gap-1.5">
                      {provider.connectionState === 'LIVE' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#826747] shrink-0 mt-0.5" />
                      )}
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>

      {/* City-by-City Coverage Matrix */}
      {snapshot.cityCoverage && snapshot.cityCoverage.length > 0 && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C6A36A]" aria-hidden="true" />
                City-Wise Provider Coverage (Chennai Default)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Active movies, venues, showtimes, and Tamil screening counts per city.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-[#826747]/25 text-[10px] uppercase text-zinc-500">
                  <th className="py-2 pr-3">City</th>
                  <th className="py-2 px-2">Effective State</th>
                  <th className="py-2 px-2">BMS</th>
                  <th className="py-2 px-2">District</th>
                  <th className="py-2 px-2">Movies</th>
                  <th className="py-2 px-2">Cinemas</th>
                  <th className="py-2 px-2">Shows</th>
                  <th className="py-2 pl-2">Tamil Shows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-[#826747]/15 text-zinc-700 dark:text-zinc-300">
                {snapshot.cityCoverage.slice(0, 10).map((row) => (
                  <tr key={row.city} className={row.city === 'Chennai' ? 'bg-[#C6A36A]/8' : ''}>
                    <td className="py-2 pr-3 font-sans font-medium text-zinc-900 dark:text-[#F1E9DC]">
                      {row.city} {row.city === 'Chennai' ? '(Default)' : ''}
                    </td>
                    <td className="py-2 px-2 text-[#C6A36A]">{row.effectiveDataState}</td>
                    <td className="py-2 px-2">{row.bmsState}</td>
                    <td className="py-2 px-2">{row.districtState}</td>
                    <td className="py-2 px-2">{row.moviesCount}</td>
                    <td className="py-2 px-2">{row.cinemasCount}</td>
                    <td className="py-2 px-2">{row.showsCount}</td>
                    <td className="py-2 pl-2">{row.tamilShowsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Provenance Inspector */}
      {inspectOptions.length > 0 && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-3">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC] flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-[#C6A36A]" aria-hidden="true" />
              Record Provenance Inspector
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Inspect exact source provider IDs, booking links, discrepancies, and last-checked timestamps for any catalog record.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="Entity type to inspect"
              value={inspectType}
              onChange={(e) => {
                setInspectType(e.target.value as 'show' | 'movie' | 'cinema');
                setInspectId('');
                setInspectResult(null);
              }}
              className="min-h-[40px] rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 px-3 text-xs text-zinc-900 dark:text-[#F1E9DC]"
            >
              <option value="show">Screening / Showtime</option>
              <option value="movie">Movie</option>
              <option value="cinema">Cinema Venue</option>
            </select>

            <select
              aria-label="Record to inspect"
              value={resolvedInspectId}
              onChange={(e) => setInspectId(e.target.value)}
              className="flex-1 min-h-[40px] rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 px-3 text-xs text-zinc-900 dark:text-[#F1E9DC]"
            >
              {inspectOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleInspectRecord}
              disabled={inspectLoading}
              data-testid="inspect-record-btn"
              className="min-h-[40px] px-4 rounded-xl bg-[#211E1A] hover:bg-[#2C2721] border border-[#C6A36A]/45 text-xs font-semibold text-[#E0C99D] whitespace-nowrap"
            >
              {inspectLoading ? 'Inspecting…' : 'Inspect Record'}
            </button>
          </div>

          {inspectError && <p className="text-xs text-red-400">{inspectError}</p>}

          {inspectResult && (
            <pre
              data-testid="inspect-record-output"
              className="p-3.5 rounded-xl bg-[#0B0A09] border border-[#826747]/30 text-[11px] font-mono text-[#E0C99D] overflow-x-auto max-h-60"
            >
              {JSON.stringify(inspectResult, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Required TMDB Attribution Block */}
      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/25 text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-zinc-800 dark:text-[#E0C99D]">TMDB Attribution:</strong> This product uses the TMDB API for supplementary movie metadata when configured, but is not endorsed or certified by TMDB.
        </span>
        <span className="font-mono text-[11px]">
          No unauthorised scraping · Commercial BMS & District API compliance enforced
        </span>
      </div>
    </section>
  );
};
