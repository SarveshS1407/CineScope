import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Lock,
  RefreshCw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  DistrictMcpConnectionStatus,
  DistrictMcpStatusSnapshot,
} from '../../server/districtMcp/types';
import { connectDistrictMcp, fetchDistrictMcpStatus } from '../../services/providers';

const MCP_STATUS_STYLES: Record<DistrictMcpConnectionStatus, string> = {
  NOT_CONFIGURED: 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-400/35',
  CONNECTING: 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-500/35',
  CONNECTED_PERSONAL_USE:
    'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-500/35',
  ACCESS_PENDING: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-500/35',
  PRODUCTION_AUTHORISED:
    'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-500/45',
  FAILED: 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-500/35',
  TEMPORARILY_UNAVAILABLE:
    'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border-orange-500/35',
};

export const DistrictMcpStatusCard: React.FC = () => {
  const [snapshot, setSnapshot] = useState<DistrictMcpStatusSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDistrictMcpStatus();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load District MCP status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleReconnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const data = await connectDistrictMcp();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'District MCP reconnect failed.');
    } finally {
      setConnecting(false);
    }
  };

  return (
    <section
      className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#C6A36A]/40 space-y-4"
      aria-label="District MCP Live Integration Status"
      data-testid="district-mcp-status-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-widest text-[#9C7A42] dark:text-[#C6A36A] flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            District MCP Client · Streamable HTTP (Separate from Partner REST)
          </div>
          <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F1E9DC]">
            Live MCP Capability Registry &amp; Access Status
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
            Endpoint: {snapshot?.endpoint ?? 'https://mcp-server.district.in/v2/mcp'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {snapshot && (
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold ${MCP_STATUS_STYLES[snapshot.status]}`}
              data-testid="district-mcp-status-badge"
            >
              {snapshot.status}
            </span>
          )}
          <button
            type="button"
            disabled={connecting}
            onClick={handleReconnect}
            data-testid="district-mcp-reconnect-btn"
            className="min-h-[38px] px-3.5 rounded-xl bg-[#922E3A] hover:bg-[#A83745] disabled:opacity-60 text-[#F1E9DC] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${connecting ? 'animate-spin' : ''}`} aria-hidden="true" />
            {connecting ? 'Discovering…' : 'Test & Rediscover'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/35 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && !snapshot ? (
        <p className="text-xs text-zinc-500">Checking District MCP backend status…</p>
      ) : snapshot ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
              <div className="text-[10px] font-mono uppercase text-zinc-500">Protocol</div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                {snapshot.protocolVersion ?? 'Not negotiated'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
              <div className="text-[10px] font-mono uppercase text-zinc-500">Guest Access</div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                {snapshot.guestAccessWorks ? 'VERIFIED (Read-Only)' : 'UNAVAILABLE'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
              <div className="text-[10px] font-mono uppercase text-zinc-500">MCP Tools / Ops</div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                {snapshot.discoveredTools.length} tools · {snapshot.discoveredOperations.length} ops
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25">
              <div className="text-[10px] font-mono uppercase text-zinc-500">Prod Booking</div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                {snapshot.productionBookingEnabled ? 'ENABLED' : 'DISABLED (Guarded)'}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#211E1A] border border-amber-500/35 dark:border-[#C6A36A]/40 text-xs text-amber-900 dark:text-[#E0C99D] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-[#C6A36A]" aria-hidden="true" />
            <div className="space-y-1">
              <p>{snapshot.accessRestrictionNotice}</p>
              <p className="text-[11px] opacity-85 font-mono">Auth: {snapshot.authMethod}</p>
            </div>
          </div>

          {/* Capability Matrix */}
          {snapshot.capabilityMatrix.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-800 dark:text-[#E0C99D] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                Discovered Capability Registry
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {snapshot.capabilityMatrix.map((cap) => (
                  <div
                    key={cap.capability}
                    className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-zinc-900 dark:text-[#F1E9DC] truncate">
                        {cap.label}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        {cap.mappedOperation ?? cap.mappedTool ?? 'No tool mapped'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold shrink-0 inline-flex items-center gap-1 ${
                        cap.enabledInCineScope
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : cap.requiresDistrictApproval
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {cap.enabledInCineScope ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          LIVE
                        </>
                      ) : cap.requiresDistrictApproval ? (
                        <>
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          APPROVAL REQ
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" aria-hidden="true" />
                          OFF
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
};
