import React from 'react';
import {
  CheckCircle2,
  Film,
  Info,
  Layers,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { AuditoriumSpec, Cinema, SeatCategorySection } from '../../domain/types';
import {
  calculateAspectRatio,
  calculateDiagonalMeters,
  calculateScreenAreaSqM,
} from '../../domain/cinemaSpecs';
import { computeAuditoriumDimensions } from '../../engine/auditoriumGeometry';
import { CONFIDENCE_METADATA } from '../../engine/reconstructionEngine';
import { formatINR } from '../../domain/bookingMath';

interface AuditoriumInfoPanelProps {
  auditorium: AuditoriumSpec;
  cinema?: Cinema;
  categorySections: SeatCategorySection[];
  open: boolean;
  onClose: () => void;
  onHighlightCategory?: (category: SeatCategorySection['category']) => void;
}

export const AuditoriumInfoPanel: React.FC<AuditoriumInfoPanelProps> = ({
  auditorium,
  cinema,
  categorySections,
  open,
  onClose,
  onHighlightCategory,
}) => {
  if (!open) return null;

  const aspect = calculateAspectRatio(auditorium.screenWidth, auditorium.screenHeight);
  const diagonal = calculateDiagonalMeters(auditorium.screenWidth, auditorium.screenHeight);
  const area = calculateScreenAreaSqM(auditorium.screenWidth, auditorium.screenHeight);
  const dims = computeAuditoriumDimensions(auditorium);
  const totalCapacity = auditorium.rows * auditorium.seatsPerRow;
  const confidence = CONFIDENCE_METADATA[auditorium.reconstructionConfidence];
  const { audioSpec } = auditorium;

  return (
    <div
      className="fixed inset-0 z-50 lg:pointer-events-none lg:inset-y-16 lg:right-3 lg:left-auto lg:w-[340px] flex items-end lg:items-stretch justify-center bg-black/65 lg:bg-transparent"
      role="dialog"
      aria-modal="false"
      aria-label={`Auditorium specifications for ${auditorium.name}`}
    >
      <div className="pointer-events-auto w-full lg:w-[340px] max-h-[82vh] lg:max-h-full bg-[#111218]/98 border-t lg:border border-white/14 rounded-t-3xl lg:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="lg:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-white truncate">
              {auditorium.name}
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              Screen {auditorium.screenNumber}
              {cinema ? ` · ${cinema.name}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close auditorium info panel"
            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#1A1C24] hover:bg-[#252834] flex items-center justify-center text-zinc-300 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable 5-group specification body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 1. DISPLAY */}
          <section className="space-y-2">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-[#C82834]" aria-hidden="true" />
              Display
            </h3>
            <div className="grid grid-cols-2 gap-2 bg-[#161820] border border-white/8 rounded-xl p-3">
              <div>
                <div className="text-[10px] text-zinc-500">Dimensions</div>
                <div className="font-mono font-semibold text-white tabular-nums">
                  {auditorium.screenWidth.toFixed(1)}m × {auditorium.screenHeight.toFixed(1)}m
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Diagonal / Area</div>
                <div className="font-mono font-semibold text-white tabular-nums">
                  {diagonal}m · {area} m²
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Aspect Ratio</div>
                <div className="font-mono text-zinc-200 tabular-nums">{aspect.ratioLabel}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Format</div>
                <div className="text-zinc-200 font-medium">{auditorium.format}</div>
              </div>
              <div className="col-span-2 pt-1.5 border-t border-white/6">
                <div className="text-[10px] text-zinc-500">Projection System</div>
                <div className="text-zinc-200">{auditorium.projectionSystem}</div>
              </div>
            </div>
          </section>

          {/* 2. AUDITORIUM */}
          <section className="space-y-2">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#D4A24E]" aria-hidden="true" />
              Auditorium
            </h3>
            <div className="grid grid-cols-2 gap-2 bg-[#161820] border border-white/8 rounded-xl p-3 tabular-nums">
              <div>
                <div className="text-[10px] text-zinc-500">Hall Envelope</div>
                <div className="font-mono text-zinc-200">
                  {dims.width.toFixed(1)}m W × {dims.depth.toFixed(1)}m D
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Floor Inclination</div>
                <div className="font-mono text-zinc-200">{auditorium.floorSlopeDeg}° stadium rake</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Rows & Capacity</div>
                <div className="font-mono text-zinc-200">
                  {auditorium.rows} rows · {totalCapacity} seats
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500">Screen Elevation</div>
                <div className="font-mono text-zinc-200">{auditorium.screenElevation.toFixed(2)}m</div>
              </div>
            </div>
          </section>

          {/* 3. AUDIO */}
          <section className="space-y-2">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Audio
            </h3>
            <div className="bg-[#161820] border border-white/8 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Audio Format</span>
                <span className="font-medium text-white">{audioSpec.audioTechnology}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Channels</span>
                <span className="text-zinc-200">
                  {audioSpec.channelConfiguration ?? 'Not verified'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Installed Speakers</span>
                <span
                  className={`font-mono font-medium ${
                    audioSpec.speakerCountVerified && audioSpec.verifiedSpeakerCount !== null
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {audioSpec.speakerCountVerified && audioSpec.verifiedSpeakerCount !== null
                    ? `${audioSpec.verifiedSpeakerCount} speakers (Verified)`
                    : 'Not verified'}
                </span>
              </div>

              {audioSpec.speakerCountVerified ? (
                <div className="pt-2 border-t border-white/8 space-y-1 text-[11px] text-zinc-300">
                  <div>
                    <span className="text-zinc-500">Front:</span>{' '}
                    {audioSpec.frontSpeakers ?? 'Not verified'}
                  </div>
                  <div>
                    <span className="text-zinc-500">Surround:</span>{' '}
                    {audioSpec.surroundSpeakers ?? 'Not verified'}
                  </div>
                  <div>
                    <span className="text-zinc-500">Overhead:</span>{' '}
                    {audioSpec.overheadSpeakers ?? 'Not verified'}
                  </div>
                  <div>
                    <span className="text-zinc-500">Subwoofers:</span>{' '}
                    {audioSpec.subwooferConfig ?? 'Not verified'}
                  </div>
                </div>
              ) : (
                <p className="pt-2 border-t border-white/8 text-[11px] text-zinc-400 leading-relaxed">
                  {audioSpec.acousticNotes}
                </p>
              )}
            </div>
          </section>

          {/* 4. SEATING */}
          <section className="space-y-2">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#E8C073]" aria-hidden="true" />
              Seating Categories
            </h3>
            <div className="space-y-1.5">
              {categorySections.map((sec) => (
                <button
                  key={sec.category}
                  type="button"
                  onClick={() => onHighlightCategory?.(sec.category)}
                  className="w-full text-left px-3 py-2.5 rounded-xl bg-[#161820] hover:bg-[#1E212C] border border-white/8 flex items-center justify-between gap-2 transition-colors"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {sec.label}{' '}
                      <span className="font-normal text-zinc-400">· {sec.rowRangeText}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 tabular-nums">
                      {sec.availableCount} / {sec.seatCount} available
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-[#E8C073] tabular-nums shrink-0">
                    {formatINR(sec.minPrice)}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* 5. CONFIDENCE */}
          <section className="space-y-2">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              Confidence & Provenance
            </h3>
            <div className="bg-[#161820] border border-white/8 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Geometry Tier</span>
                <span className="font-mono font-semibold text-white">{confidence.label}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Data State</span>
                <span className="font-mono text-zinc-200">{auditorium.dataState ?? 'SAMPLE'}</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed pt-1 border-t border-white/6 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-500" aria-hidden="true" />
                <span>{auditorium.reconstructionSource}</span>
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
