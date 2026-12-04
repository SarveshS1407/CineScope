import React, { useState } from 'react';
import {
  Check,
  Columns2,
  Download,
  Eye,
  Heart,
  Moon,
  RotateCcw,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  BRAND_CONCEPTS,
  type BrandConceptId,
  buildConceptIconSvgString,
  getBrandConceptMeta,
} from '../../domain/brandIdentity';
import { BrandSymbolSvg, CineScopeBrandMark } from './CineScopeBrandMark';
import { useBrandIdentity } from './BrandIdentityContext';

function downloadSvgAsset(conceptId: BrandConceptId, tone: 'dark' | 'light' | 'monochrome-dark') {
  const svg = buildConceptIconSvgString(conceptId, tone);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cinescope-${conceptId}-${tone}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LogoComparisonGallery: React.FC = () => {
  const {
    selectedConcept,
    previewConcept,
    effectiveConcept,
    shortlistedConcepts,
    selectConcept,
    setPreviewConcept,
    toggleShortlist,
  } = useBrandIdentity();

  const [compareOpen, setCompareOpen] = useState(false);
  const [chromePreviewSurface, setChromePreviewSurface] = useState<'dark' | 'light'>('dark');

  const activeMeta = getBrandConceptMeta(selectedConcept);
  const previewMeta = getBrandConceptMeta(effectiveConcept);

  return (
    <section
      className="space-y-6 scroll-mt-24"
      aria-label="CineScope Brand Identity & Logo Comparison Gallery"
      data-testid="logo-comparison-gallery"
    >
      {/* Header & Active Status */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#9C7A42] dark:text-[#C6A36A] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              CineScope Brand Identity Studio · Six Original Directions
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-[#F1E9DC]">
              Explore &amp; Compare Brand Concepts
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Six genuinely distinct vector identities inspired by &ldquo;Your seat. Your perspective. Your cinema.&rdquo; Preview any concept live in the header, mobile navigation, or app icon before explicitly applying it across CineScope.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareOpen((v) => !v)}
              data-testid="toggle-shortlist-compare-btn"
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                compareOpen
                  ? 'bg-[#922E3A] text-[#F1E9DC] border-[#C6A36A]/50'
                  : 'bg-zinc-100 dark:bg-[#211E1A] text-zinc-800 dark:text-[#F1E9DC] border-zinc-200 dark:border-[#826747]/35 hover:border-[#C6A36A]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
              Compare Shortlist ({shortlistedConcepts.length})
            </button>

            {selectedConcept !== 'legacy' && (
              <button
                type="button"
                onClick={() => selectConcept('legacy')}
                data-testid="revert-brand-btn"
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 bg-zinc-100 dark:bg-[#1B1917] text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-[#826747]/30 hover:border-[#C6A36A]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Revert to Default
              </button>
            )}
          </div>
        </div>

        {/* Active vs Preview Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-zinc-500 dark:text-zinc-400">Applied Identity:</span>
            <span
              className="font-semibold text-zinc-900 dark:text-[#F1E9DC]"
              data-testid="active-brand-identity-label"
            >
              {activeMeta ? `Concept ${activeMeta.number} — ${activeMeta.name}` : 'Default CineScope Mark (Fallback)'}
            </span>
            {previewConcept && previewConcept !== selectedConcept && (
              <span className="px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-500/35 font-medium">
                Live Previewing: {previewMeta?.name ?? 'Default'}
              </span>
            )}
          </div>

          {previewConcept && previewConcept !== selectedConcept && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectConcept(previewConcept)}
                className="px-3 py-1.5 rounded-lg bg-[#922E3A] text-[#F1E9DC] font-semibold"
              >
                Confirm &amp; Apply Preview
              </button>
              <button
                type="button"
                onClick={() => setPreviewConcept(null)}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              >
                Cancel Preview
              </button>
            </div>
          )}
        </div>

        {/* Live Context Preview Bar: App Header, Mobile Navigation, App Icon & Loading Screen */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-700 dark:text-[#E0C99D]">
              Live Context Preview ({previewMeta ? previewMeta.name : 'Default Mark'})
            </span>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#211E1A] border border-zinc-200 dark:border-[#826747]/30 text-[11px]">
              <button
                type="button"
                onClick={() => setChromePreviewSurface('dark')}
                className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-medium ${
                  chromePreviewSurface === 'dark'
                    ? 'bg-[#0B0A09] text-[#F1E9DC]'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Moon className="w-3 h-3" aria-hidden="true" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => setChromePreviewSurface('light')}
                className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-medium ${
                  chromePreviewSurface === 'light'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Sun className="w-3 h-3" aria-hidden="true" />
                Light
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Desktop Header Preview */}
            <div
              className={`p-3.5 rounded-xl border ${
                chromePreviewSurface === 'dark'
                  ? 'bg-[#0B0A09] border-[#826747]/35 text-[#F1E9DC]'
                  : 'bg-[#FAF7F2] border-zinc-300 text-zinc-900'
              }`}
            >
              <div className="text-[10px] font-mono uppercase opacity-65 mb-2.5">
                Application Header Preview
              </div>
              <div className="flex items-center justify-between gap-3">
                <CineScopeBrandMark
                  conceptId={effectiveConcept}
                  variant="horizontal"
                  tone={chromePreviewSurface}
                  size="sm"
                  animated
                />
                <div className="flex items-center gap-2.5 text-[11px] opacity-70">
                  <span>Home</span>
                  <span>Explore</span>
                  <span>Bookings</span>
                </div>
              </div>
            </div>

            {/* Mobile Nav & App Icon Preview */}
            <div
              className={`p-3.5 rounded-xl border ${
                chromePreviewSurface === 'dark'
                  ? 'bg-[#0B0A09] border-[#826747]/35 text-[#F1E9DC]'
                  : 'bg-[#FAF7F2] border-zinc-300 text-zinc-900'
              }`}
            >
              <div className="text-[10px] font-mono uppercase opacity-65 mb-2.5 flex items-center gap-1">
                <Smartphone className="w-3 h-3" aria-hidden="true" />
                Mobile Header &amp; Launcher Icon
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BrandSymbolSvg
                    conceptId={effectiveConcept}
                    sizePx={42}
                    tone={chromePreviewSurface}
                  />
                  <div>
                    <div className="text-xs font-semibold">CineScope</div>
                    <div className="text-[10px] opacity-65">42px App Icon</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <BrandSymbolSvg conceptId={effectiveConcept} sizePx={24} tone={chromePreviewSurface} />
                  <BrandSymbolSvg conceptId={effectiveConcept} sizePx={16} tone={chromePreviewSurface} />
                </div>
              </div>
            </div>

            {/* Loading Screen & Vector Export */}
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                chromePreviewSurface === 'dark'
                  ? 'bg-[#0B0A09] border-[#826747]/35 text-[#F1E9DC]'
                  : 'bg-[#FAF7F2] border-zinc-300 text-zinc-900'
              }`}
            >
              <CineScopeBrandMark
                conceptId={effectiveConcept}
                variant="stacked"
                tone={chromePreviewSurface}
                size="sm"
              />
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadSvgAsset(effectiveConcept, 'dark')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#922E3A] text-[#F1E9DC] text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  SVG Dark
                </button>
                <button
                  type="button"
                  onClick={() => downloadSvgAsset(effectiveConcept, 'monochrome-dark')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#211E1A] text-[#E0C99D] border border-[#826747]/40 text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  SVG Mono
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-Side Shortlist Comparison */}
      {compareOpen && (
        <div
          className="p-5 rounded-2xl bg-white dark:bg-[#151413] border-2 border-[#C6A36A]/55 space-y-4"
          data-testid="shortlist-comparison-panel"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC]">
              Side-by-Side Shortlist Comparison
            </h3>
            <span className="text-xs text-zinc-500">
              {shortlistedConcepts.length === 0
                ? 'Tap the heart on any concept below to add it to your shortlist.'
                : `${shortlistedConcepts.length} concepts shortlisted`}
            </span>
          </div>

          {shortlistedConcepts.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {shortlistedConcepts.map((id) => {
                const concept = BRAND_CONCEPTS.find((c) => c.id === id);
                if (!concept) return null;
                const isSelected = selectedConcept === concept.id;
                return (
                  <div
                    key={concept.id}
                    className="p-4 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/35 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                        {concept.number}. {concept.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => selectConcept(concept.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#922E3A] text-[#F1E9DC]'
                        }`}
                      >
                        {isSelected ? 'Applied' : 'Apply'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-3 rounded-lg bg-[#0B0A09] flex items-center justify-center">
                        <CineScopeBrandMark
                          conceptId={concept.id}
                          variant="horizontal"
                          tone="dark"
                          size="sm"
                        />
                      </div>
                      <div className="p-3 rounded-lg bg-[#FAF7F2] border border-zinc-200 flex items-center justify-center">
                        <CineScopeBrandMark
                          conceptId={concept.id}
                          variant="horizontal"
                          tone="light"
                          size="sm"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      {concept.personality}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* All Six Distinct Concepts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {BRAND_CONCEPTS.map((concept) => {
          const isApplied = selectedConcept === concept.id;
          const isPreviewing = previewConcept === concept.id;
          const isShortlisted = shortlistedConcepts.includes(concept.id);

          return (
            <article
              key={concept.id}
              data-testid={`brand-concept-card-${concept.id}`}
              className={`p-5 rounded-2xl bg-white dark:bg-[#151413] border transition-colors space-y-4 ${
                isApplied
                  ? 'border-[#C6A36A] ring-1 ring-[#C6A36A]/50'
                  : isPreviewing
                    ? 'border-amber-500/70'
                    : 'border-zinc-200 dark:border-[#826747]/30'
              }`}
            >
              {/* Title Row */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[#9C7A42] dark:text-[#C6A36A]">
                    Concept 0{concept.number}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                    {concept.name}
                  </h3>
                  <p className="text-xs font-medium text-zinc-500 dark:text-[#E0C99D]/80 mt-0.5">
                    {concept.personality}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleShortlist(concept.id)}
                  aria-label={isShortlisted ? `Remove ${concept.name} from shortlist` : `Shortlist ${concept.name}`}
                  className={`min-h-[36px] min-w-[36px] rounded-xl border flex items-center justify-center transition-colors ${
                    isShortlisted
                      ? 'bg-[#922E3A]/15 border-[#922E3A] text-[#922E3A] dark:text-[#E0C99D]'
                      : 'bg-zinc-50 dark:bg-[#1B1917] border-zinc-200 dark:border-[#826747]/30 text-zinc-400 hover:text-[#C6A36A]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isShortlisted ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Dark & Light Primary Wordmark Previews */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-4 rounded-xl bg-[#0B0A09] border border-[#826747]/35 flex flex-col items-center justify-center gap-2 min-h-[86px]">
                  <CineScopeBrandMark
                    conceptId={concept.id}
                    variant="horizontal"
                    tone="dark"
                    size="md"
                  />
                  <span className="text-[10px] font-mono text-zinc-400">Dark Background</span>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF7F2] border border-zinc-300 flex flex-col items-center justify-center gap-2 min-h-[86px]">
                  <CineScopeBrandMark
                    conceptId={concept.id}
                    variant="horizontal"
                    tone="light"
                    size="md"
                  />
                  <span className="text-[10px] font-mono text-zinc-500">Light Background</span>
                </div>
              </div>

              {/* App Icon, Small-Size Legibility & Monochrome Strip */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25 flex flex-col items-center justify-center gap-1.5">
                  <BrandSymbolSvg conceptId={concept.id} sizePx={36} tone="dark" />
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">App Icon</span>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/25 flex flex-col items-center justify-center gap-1.5">
                  <div className="flex items-end gap-2">
                    <BrandSymbolSvg conceptId={concept.id} sizePx={24} tone="dark" />
                    <BrandSymbolSvg conceptId={concept.id} sizePx={16} tone="dark" />
                  </div>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">24px &amp; 16px</span>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 flex flex-col items-center justify-center gap-1.5">
                  <div className="flex items-center gap-2">
                    <BrandSymbolSvg conceptId={concept.id} sizePx={26} tone="monochrome-dark" />
                    <BrandSymbolSvg conceptId={concept.id} sizePx={26} tone="monochrome-light" />
                  </div>
                  <span className="text-[10px] text-zinc-400">Monochrome</span>
                </div>
              </div>

              {/* Design Rationale */}
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {concept.rationale}
              </p>

              {/* Actions: Live Preview in Header/Nav vs Explicit Apply */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewConcept(isPreviewing ? null : concept.id)
                  }
                  data-testid={`preview-brand-${concept.id}`}
                  className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    isPreviewing
                      ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-500/60 text-amber-900 dark:text-amber-200'
                      : 'bg-zinc-100 dark:bg-[#211E1A] border-zinc-200 dark:border-[#826747]/35 text-zinc-800 dark:text-[#F1E9DC] hover:border-[#C6A36A]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  {isPreviewing ? 'Stop Header Preview' : 'Preview in Header'}
                </button>

                <button
                  type="button"
                  onClick={() => selectConcept(concept.id)}
                  data-testid={`apply-brand-${concept.id}`}
                  className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    isApplied
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#922E3A] hover:bg-[#A83745] text-[#F1E9DC]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {isApplied ? 'Active Brand Identity' : 'Select & Apply'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
