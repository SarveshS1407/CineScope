import React, { useMemo, useState } from 'react';
import { Info, Maximize2, Plus, X } from 'lucide-react';
import type { AuditoriumSpec, Cinema } from '../../domain/types';
import { computeProportionalScreenComparison } from '../../domain/cinemaSpecs';
import { CONFIDENCE_METADATA } from '../../engine/reconstructionEngine';

interface ScreenSizeComparisonProps {
  allAuditoriums: AuditoriumSpec[];
  allCinemas: Cinema[];
  initialAuditoriumIds: string[];
  title?: string;
}

export const ScreenSizeComparison: React.FC<ScreenSizeComparisonProps> = ({
  allAuditoriums,
  allCinemas,
  initialAuditoriumIds,
  title = 'Proportional Screen Size Comparison',
}) => {
  const defaultIds = useMemo(() => {
    const valid = initialAuditoriumIds.filter((id) => allAuditoriums.some((a) => a.id === id));
    if (valid.length >= 2) return valid.slice(0, 3);
    const merged = [...valid];
    for (const a of allAuditoriums) {
      if (!merged.includes(a.id)) merged.push(a.id);
      if (merged.length >= 2) break;
    }
    return merged;
  }, [allAuditoriums, initialAuditoriumIds]);

  const [selectedIds, setSelectedIds] = useState<string[]>(defaultIds);

  const cinemaLookup = useMemo(
    () => Object.fromEntries(allCinemas.map((c) => [c.id, c])),
    [allCinemas],
  );

  const selectedSpecs = useMemo(
    () =>
      selectedIds
        .map((id) => allAuditoriums.find((a) => a.id === id))
        .filter((a): a is AuditoriumSpec => Boolean(a)),
    [selectedIds, allAuditoriums],
  );

  const comparison = useMemo(
    () => computeProportionalScreenComparison(selectedSpecs, cinemaLookup),
    [selectedSpecs, cinemaLookup],
  );

  const availableToAdd = useMemo(
    () => allAuditoriums.filter((a) => !selectedIds.includes(a.id)),
    [allAuditoriums, selectedIds],
  );

  const handleChangeSlot = (slotIdx: number, newId: string) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      next[slotIdx] = newId;
      return next;
    });
  };

  const handleAddThird = () => {
    if (selectedIds.length >= 3 || availableToAdd.length === 0) return;
    setSelectedIds((prev) => [...prev, availableToAdd[0].id]);
  };

  const handleRemoveSlot = (slotIdx: number) => {
    if (selectedIds.length <= 2) return;
    setSelectedIds((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Maximize2 className="w-4 h-4 text-[#C82834]" aria-hidden="true" />
            {title}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            True-to-scale screen silhouettes rendered on a shared {comparison.sharedScaleMaxWidthMeters}m metric scale.
          </p>
        </div>

        {selectedIds.length < 3 && availableToAdd.length > 0 && (
          <button
            type="button"
            onClick={handleAddThird}
            className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-[#1B1D26] hover:bg-zinc-200 dark:hover:bg-[#252836] border border-zinc-200 dark:border-white/10 text-xs font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Compare 3rd Screen
          </button>
        )}
      </div>

      {/* Auditorium Selector Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {selectedIds.map((id, idx) => (
          <div key={`${id}-${idx}`} className="flex items-center gap-1.5">
            <select
              aria-label={`Select auditorium ${idx + 1} to compare`}
              value={id}
              onChange={(e) => handleChangeSlot(idx, e.target.value)}
              className="flex-1 min-h-[40px] rounded-xl bg-zinc-100 dark:bg-[#1A1C24] border border-zinc-200 dark:border-white/10 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#C82834]"
            >
              {allAuditoriums.map((a) => {
                const cin = cinemaLookup[a.cinemaId];
                const disabled = selectedIds.includes(a.id) && a.id !== id;
                return (
                  <option key={a.id} value={a.id} disabled={disabled}>
                    {cin?.city} · {cin?.name} — {a.name} ({a.screenWidth}m)
                  </option>
                );
              })}
            </select>
            {selectedIds.length > 2 && (
              <button
                type="button"
                onClick={() => handleRemoveSlot(idx)}
                aria-label="Remove auditorium from comparison"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-100 dark:bg-[#1A1C24] border border-zinc-200 dark:border-white/10 flex items-center justify-center text-zinc-500 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Shared Metric Scale Visual Silhouettes */}
      <div className="rounded-2xl bg-[#0B0C10] border border-white/10 p-4 sm:p-5 space-y-5">
        {/* Metric Scale Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            <span>Shared Metric Width Scale</span>
            <span>0m – {comparison.sharedScaleMaxWidthMeters}m</span>
          </div>
          <div className="relative h-5 border-b border-white/15">
            {comparison.scaleTicksMeters.map((tick) => {
              const leftPct = (tick / comparison.sharedScaleMaxWidthMeters) * 100;
              return (
                <div
                  key={tick}
                  style={{ left: `${leftPct}%` }}
                  className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center"
                >
                  <span className="text-[10px] font-mono text-zinc-400 tabular-nums">{tick}m</span>
                  <span className="w-px h-2 bg-white/30" />
                </div>
              );
            })}
          </div>
        </div>

        {/* Proportional Screen Frames (True Width & Height Ratios) */}
        <div className="space-y-4">
          {comparison.entries.map((entry, idx) => {
            const accentColor =
              idx === 0
                ? 'border-[#C82834] bg-[#C82834]/18'
                : idx === 1
                  ? 'border-[#D4A24E] bg-[#D4A24E]/16'
                  : 'border-sky-400/70 bg-sky-500/14';

            return (
              <div key={entry.spec.id} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <div className="font-medium text-white">
                    {entry.spec.name}{' '}
                    <span className="text-zinc-400 font-normal">
                      · {entry.cinemaName} ({entry.city})
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#E8C073] tabular-nums">
                    {entry.screenWidthMeters.toFixed(1)}m × {entry.screenHeightMeters.toFixed(1)}m ·{' '}
                    {entry.aspectRatio.ratioLabel} · {entry.relativeAreaPctOfLargest}% area
                  </div>
                </div>

                {/* Proportional Visual Canvas — width% strictly equals screenWidth / sharedScaleMaxWidthMeters */}
                <div className="w-full bg-[#12141C] rounded-lg p-2.5 border border-white/6">
                  <div
                    data-testid={`screen-silhouette-${idx}`}
                    style={{
                      width: `${entry.proportionalWidthPct}%`,
                      aspectRatio: `${entry.screenWidthMeters} / ${entry.screenHeightMeters}`,
                      maxHeight: '118px',
                    }}
                    className={`rounded border-2 ${accentColor} flex flex-col items-center justify-center px-2 text-center transition-all`}
                  >
                    <span className="font-mono text-xs sm:text-sm font-semibold text-white tabular-nums">
                      {entry.screenWidthMeters.toFixed(1)}m × {entry.screenHeightMeters.toFixed(1)}m
                    </span>
                    <span className="text-[10px] font-mono text-zinc-300 tabular-nums">
                      {entry.screenAreaSqM} m² · Diag {entry.screenDiagonalMeters}m
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Structured Side-by-Side Technical Comparison Grid */}
      <div
        className={`grid grid-cols-1 ${
          comparison.entries.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
        } gap-3`}
      >
        {comparison.entries.map((entry) => {
          const conf = CONFIDENCE_METADATA[entry.spec.reconstructionConfidence];
          const { audioSpec } = entry.spec;
          return (
            <div
              key={entry.spec.id}
              className="p-4 rounded-xl bg-zinc-50 dark:bg-[#171922] border border-zinc-200 dark:border-white/8 space-y-2.5 text-xs"
            >
              <div>
                <div className="font-display font-semibold text-sm text-zinc-900 dark:text-white">
                  {entry.spec.name}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {entry.cinemaName} · Screen {entry.spec.screenNumber}
                </div>
              </div>

              <dl className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-white/8 tabular-nums">
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Format</dt>
                  <dd className="font-medium text-zinc-900 dark:text-zinc-100">{entry.spec.format}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Projection</dt>
                  <dd className="text-zinc-800 dark:text-zinc-200 text-right">
                    {entry.spec.projectionSystem}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Audio</dt>
                  <dd className="text-zinc-800 dark:text-zinc-200 text-right">
                    {audioSpec.audioTechnology}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Speaker Count</dt>
                  <dd className="font-mono text-right text-zinc-800 dark:text-zinc-200">
                    {audioSpec.speakerCountVerified && audioSpec.verifiedSpeakerCount !== null
                      ? `${audioSpec.verifiedSpeakerCount} (Verified)`
                      : 'Not verified'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Capacity / Rows</dt>
                  <dd className="font-mono text-zinc-800 dark:text-zinc-200">
                    {entry.totalCapacity} seats · {entry.spec.rows} rows
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Confidence</dt>
                  <dd className="font-mono text-zinc-700 dark:text-zinc-300">{conf.label}</dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-zinc-200 dark:border-white/8 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="text-zinc-700 dark:text-zinc-300 font-medium">Categories:</span>{' '}
                {entry.seatCategorySummary.map((c) => `${c.category} (${c.rowRange})`).join(' · ')}
              </div>
            </div>
          );
        })}
      </div>

      {/* Honest Viewing Guidance Note */}
      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed flex items-start gap-2 pt-1">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" aria-hidden="true" />
        <span>
          Raw screen width is only one factor in cinema immersion — viewing distance, row elevation,
          film aspect ratio (1.90:1 vs 2.39:1), and laser projection brightness significantly affect
          perceived clarity. Use the 3D Auditorium Preview to inspect exact seat perspective.
        </span>
      </p>
    </section>
  );
};
