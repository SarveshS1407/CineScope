import React, { useMemo, useState } from 'react';
import { Eye, Info, Sparkles, Users } from 'lucide-react';
import type { BuiltDistrictSeatLayout } from '../../engine/districtSeatLayout';
import {
  buildSeatSenseRecommendations,
  compareSeatsSideBySide,
  type SeatSensePriority,
} from '../../engine/seatSense';
import { computeCrowdOccupancy } from '../../engine/movieIntelligence';
import { formatINR } from '../../domain/bookingMath';

interface SeatSensePanelProps {
  layout: BuiltDistrictSeatLayout;
  selectedSeatIds: string[];
  onSelectRecommendedSeat: (seatId: string) => void;
  onPreviewSeatIn3D: (seatId: string) => void;
}

const PRIORITIES: Array<{ id: SeatSensePriority; label: string }> = [
  { id: 'OVERALL', label: 'Overall' },
  { id: 'VALUE', label: 'Value' },
  { id: 'CENTRE', label: 'Centre' },
  { id: 'PREMIUM', label: 'Premium' },
];

export const SeatSensePanel: React.FC<SeatSensePanelProps> = ({
  layout,
  selectedSeatIds,
  onSelectRecommendedSeat,
  onPreviewSeatIn3D,
}) => {
  const [priority, setPriority] = useState<SeatSensePriority>('OVERALL');
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);

  const recommendations = useMemo(
    () => buildSeatSenseRecommendations(layout, priority),
    [layout, priority],
  );

  const crowd = useMemo(
    () =>
      computeCrowdOccupancy(
        layout.inventory.renderedAvailableSeats,
        layout.inventory.renderedTotalSeats,
      ),
    [layout.inventory.renderedAvailableSeats, layout.inventory.renderedTotalSeats],
  );

  const comparisonIds = useMemo(() => {
    if (selectedSeatIds.length >= 2) return selectedSeatIds.slice(0, 3);
    return recommendations.slice(0, 2).map((r) => r.seatId);
  }, [selectedSeatIds, recommendations]);

  const comparisonEvals = useMemo(
    () => compareSeatsSideBySide(comparisonIds, layout, priority),
    [comparisonIds, layout, priority],
  );

  const activeEval = useMemo(() => {
    const targetId =
      inspectedSeatId ?? selectedSeatIds[selectedSeatIds.length - 1] ?? recommendations[0]?.seatId;
    if (!targetId) return null;
    const found = recommendations.find((r) => r.seatId === targetId)?.evaluation;
    if (found) return found;
    return compareSeatsSideBySide([targetId], layout, priority)[0] ?? null;
  }, [inspectedSeatId, selectedSeatIds, recommendations, layout, priority]);

  if (layout.mode === 'UNAVAILABLE' || layout.mode === 'FREE_SEATING' || recommendations.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="seatsense-panel"
      aria-label="SeatSense and Experience Score"
      className="rounded-2xl bg-white dark:bg-[#18191B] border border-zinc-200 dark:border-white/10 p-4 sm:p-5 space-y-5"
    >
      {/* Header + Crowd Intelligence Badge */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#8E4A55] dark:text-[#C7A878] font-semibold inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>SeatSense &amp; Experience Score</span>
          </p>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-900 dark:text-[#F3F2EE]">
            DON&apos;T JUST CHOOSE A SEAT. KNOW YOUR VIEW.
          </h2>
        </div>

        {/* Honest Crowd Intelligence Occupancy Pill */}
        <div
          data-testid="crowd-intelligence-badge"
          className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#222326] border border-zinc-200 dark:border-white/10 text-xs flex items-center gap-2"
        >
          <Users className="w-3.5 h-3.5 text-[#C7A878] shrink-0" aria-hidden="true" />
          <div>
            <div className="font-semibold text-zinc-900 dark:text-[#F3F2EE] leading-tight">
              {crowd.label}
            </div>
            <div className="text-[10px] text-zinc-500 dark:text-[#A8A8A5]">{crowd.detail}</div>
          </div>
        </div>
      </div>

      {/* Priority Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-zinc-500 dark:text-[#A8A8A5]">Prioritise:</span>
        <div className="inline-flex flex-wrap gap-1.5" role="radiogroup" aria-label="SeatSense priority">
          {PRIORITIES.map((p) => {
            const active = p.id === priority;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`seatsense-priority-${p.id.toLowerCase()}`}
                onClick={() => setPriority(p.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-[#8E4A55] border-[#8E4A55] text-[#F3F2EE]'
                    : 'bg-zinc-50 dark:bg-[#222326] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-[#A8A8A5] hover:border-[#C7A878]/50'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Deterministic SeatSense Recommendation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
        {recommendations.map((rec) => {
          const isSelected = selectedSeatIds.includes(rec.seatId);
          return (
            <div
              key={rec.tag}
              data-testid={`seatsense-rec-${rec.tag.toLowerCase()}`}
              onMouseEnter={() => setInspectedSeatId(rec.seatId)}
              className={`rounded-xl p-3 border transition-colors flex flex-col justify-between gap-2.5 ${
                isSelected
                  ? 'bg-[#C7A878]/12 border-[#C7A878]'
                  : 'bg-zinc-50 dark:bg-[#1E1E1E] border-zinc-200 dark:border-white/8 hover:border-[#C7A878]/45'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E4A55] dark:text-[#C7A878] font-semibold">
                    {rec.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#090909] text-[#C7A878] font-mono text-[10px] font-bold tabular-nums">
                    {rec.evaluation.experienceScore}
                  </span>
                </div>
                <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-[#F3F2EE]">
                  Seat {rec.evaluation.label}
                  {rec.evaluation.price > 0 ? ` · ${formatINR(rec.evaluation.price)}` : ''}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5] leading-snug">
                  {rec.evaluation.areaName} · {rec.evaluation.distanceMeters}m · {rec.evaluation.fovCoverageDeg}° FOV
                </p>
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSelectRecommendedSeat(rec.seatId)}
                  className={`flex-1 min-h-[30px] px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#C7A878] text-[#090909]'
                      : 'bg-[#8E4A55] hover:bg-[#A63A47] text-[#F3F2EE]'
                  }`}
                >
                  {isSelected ? 'Selected' : 'Select'}
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewSeatIn3D(rec.seatId)}
                  aria-label={`Preview 3D Screen View from seat ${rec.evaluation.label}`}
                  className="min-h-[30px] px-2 rounded-lg bg-zinc-200 dark:bg-[#2A2A2A] hover:bg-zinc-300 dark:hover:bg-[#333333] text-zinc-800 dark:text-[#F3F2EE] text-[11px] inline-flex items-center gap-1 transition-colors"
                >
                  <Eye className="w-3 h-3 text-[#C7A878]" aria-hidden="true" />
                  <span>3D</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Experience Score Breakdown + Side-by-Side Comparison */}
      {activeEval && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl bg-zinc-50 dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-[#F3F2EE]">
                  Experience Score — Seat {activeEval.label} ({activeEval.areaName})
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5] mt-0.5">
                  {activeEval.explanation}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-2xl font-bold text-[#8E4A55] dark:text-[#C7A878] tabular-nums">
                  {activeEval.experienceScore}
                </div>
                <div className="text-[9px] font-mono uppercase text-zinc-500">/ 100</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
              {[
                { label: 'Angle', val: activeEval.factors.viewingAngle },
                { label: 'Distance', val: activeEval.factors.screenDistance },
                { label: 'Centre', val: activeEval.factors.horizontalBalance },
                { label: 'Neck Tilt', val: activeEval.factors.verticalComfort },
                { label: 'Value', val: activeEval.factors.valueScore },
              ].map((f) => (
                <div key={f.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-500 dark:text-[#A8A8A5]">{f.label}</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-[#F3F2EE] tabular-nums">
                      {f.val}
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-zinc-200 dark:bg-[#2C2C2C] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#C7A878]"
                      style={{ width: `${f.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Side-by-Side Comparison (2-3 seats) */}
          {comparisonEvals.length >= 2 && (
            <div className="rounded-xl bg-zinc-50 dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-zinc-900 dark:text-[#F3F2EE]">
                {selectedSeatIds.length >= 2
                  ? 'Comparing Your Selected Seats'
                  : 'Side-by-Side Seat Comparison'}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left">
                  <thead>
                    <tr className="text-zinc-500 dark:text-[#A8A8A5] border-b border-zinc-200 dark:border-white/8">
                      <th className="py-1 pr-2 font-medium">Seat</th>
                      <th className="py-1 px-2 font-medium">Score</th>
                      <th className="py-1 px-2 font-medium">Distance</th>
                      <th className="py-1 px-2 font-medium">Angle</th>
                      <th className="py-1 pl-2 font-medium text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-white/6 font-mono tabular-nums">
                    {comparisonEvals.map((ev) => (
                      <tr key={ev.seatId}>
                        <td className="py-1.5 pr-2 font-semibold text-zinc-900 dark:text-[#F3F2EE]">
                          {ev.label}
                        </td>
                        <td className="py-1.5 px-2 text-[#8E4A55] dark:text-[#C7A878] font-semibold">
                          {ev.experienceScore}/100
                        </td>
                        <td className="py-1.5 px-2 text-zinc-600 dark:text-[#A8A8A5]">
                          {ev.distanceMeters}m
                        </td>
                        <td className="py-1.5 px-2 text-zinc-600 dark:text-[#A8A8A5]">
                          {ev.horizontalAngleDeg}°
                        </td>
                        <td className="py-1.5 pl-2 text-right text-zinc-900 dark:text-[#F3F2EE]">
                          {ev.price > 0 ? formatINR(ev.price) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeEval && (
        <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5] flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#C7A878] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{activeEval.disclaimer}</span>
        </p>
      )}
    </section>
  );
};
