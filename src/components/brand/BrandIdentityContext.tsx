import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  BRAND_SHORTLIST_STORAGE_KEY,
  DEFAULT_BRAND_CONCEPT,
  type BrandConceptId,
  isValidBrandConceptId,
  loadPersistedBrandConcept,
  persistBrandConcept,
  syncBrowserFavicon,
} from '../../domain/brandIdentity';

interface BrandIdentityContextValue {
  /** Persisted, explicitly selected brand identity (defaults to 'cinematic-c') */
  selectedConcept: BrandConceptId;
  /** Optional temporary live preview concept in header/nav while browsing the gallery */
  previewConcept: BrandConceptId | null;
  /** Effective concept currently displayed in chrome (preview if active, otherwise selected) */
  effectiveConcept: BrandConceptId;
  shortlistedConcepts: Array<Exclude<BrandConceptId, 'legacy'>>;
  selectConcept: (id: BrandConceptId) => void;
  setPreviewConcept: (id: BrandConceptId | null) => void;
  toggleShortlist: (id: Exclude<BrandConceptId, 'legacy'>) => void;
}

const BrandIdentityContext = createContext<BrandIdentityContextValue | null>(null);

export const BrandIdentityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedConcept, setSelectedConcept] = useState<BrandConceptId>(() =>
    loadPersistedBrandConcept(),
  );
  const [previewConcept, setPreviewConcept] = useState<BrandConceptId | null>(null);
  const [shortlistedConcepts, setShortlistedConcepts] = useState<
    Array<Exclude<BrandConceptId, 'legacy'>>
  >(() => {
    try {
      const raw = localStorage.getItem(BRAND_SHORTLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (id): id is Exclude<BrandConceptId, 'legacy'> =>
              id !== 'legacy' && isValidBrandConceptId(id),
          );
        }
      }
    } catch {
      // ignore storage errors
    }
    return ['cinematic-c', 'perspective-frame'];
  });

  const effectiveConcept = previewConcept ?? selectedConcept;

  useEffect(() => {
    persistBrandConcept(selectedConcept);
    syncBrowserFavicon(effectiveConcept);
  }, [selectedConcept, effectiveConcept]);

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_SHORTLIST_STORAGE_KEY, JSON.stringify(shortlistedConcepts));
    } catch {
      // ignore
    }
  }, [shortlistedConcepts]);

  const value = useMemo<BrandIdentityContextValue>(
    () => ({
      selectedConcept,
      previewConcept,
      effectiveConcept,
      shortlistedConcepts,
      selectConcept: (id) => {
        setSelectedConcept(id);
        setPreviewConcept(null);
      },
      setPreviewConcept,
      toggleShortlist: (id) => {
        setShortlistedConcepts((prev) =>
          prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
      },
    }),
    [selectedConcept, previewConcept, effectiveConcept, shortlistedConcepts],
  );

  return <BrandIdentityContext.Provider value={value}>{children}</BrandIdentityContext.Provider>;
};

export function useBrandIdentity(): BrandIdentityContextValue {
  const ctx = useContext(BrandIdentityContext);
  if (!ctx) {
    return {
      selectedConcept: DEFAULT_BRAND_CONCEPT,
      previewConcept: null,
      effectiveConcept: DEFAULT_BRAND_CONCEPT,
      shortlistedConcepts: [],
      selectConcept: () => {},
      setPreviewConcept: () => {},
      toggleShortlist: () => {},
    };
  }
  return ctx;
}
