import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BRAND_CONCEPTS,
  DEFAULT_BRAND_CONCEPT,
  buildConceptFaviconDataUrl,
  buildConceptIconSvgString,
  isValidBrandConceptId,
  resolveBrandPalette,
} from './brandIdentity';

describe('CineScope Brand Identity System', () => {
  it('provides seven distinct original logo concepts with Cinematic C as default', () => {
    assert.equal(DEFAULT_BRAND_CONCEPT, 'cinematic-c');
    assert.equal(BRAND_CONCEPTS.length, 7);
    const ids = new Set(BRAND_CONCEPTS.map((c) => c.id));
    assert.equal(ids.size, 7);
    assert.ok(isValidBrandConceptId('cinematic-c'));
    assert.ok(isValidBrandConceptId('legacy'));
    assert.ok(isValidBrandConceptId('perspective-frame'));
    assert.ok(isValidBrandConceptId('signature-wordmark'));
    assert.equal(isValidBrandConceptId('invalid-concept'), false);
  });

  it('generates distinct valid vector SVGs and favicon data URLs for every concept across tones', () => {
    const svgs = new Set<string>();
    for (const concept of BRAND_CONCEPTS) {
      const darkSvg = buildConceptIconSvgString(concept.id, 'dark');
      const lightSvg = buildConceptIconSvgString(concept.id, 'light');
      const monoSvg = buildConceptIconSvgString(concept.id, 'monochrome-dark');

      assert.ok(darkSvg.startsWith('<svg ') && darkSvg.endsWith('</svg>'));
      assert.ok(darkSvg.includes('#0B0C10'));
      assert.ok(lightSvg.includes('#17191E'));
      assert.ok(monoSvg.includes('#0B0C10'));
      svgs.add(darkSvg);

      const faviconUrl = buildConceptFaviconDataUrl(concept.id);
      assert.ok(faviconUrl.startsWith('data:image/svg+xml,'));
    }
    // Every concept produces genuinely distinct vector geometry
    assert.equal(svgs.size, 7);

    const lightPalette = resolveBrandPalette('light');
    const darkPalette = resolveBrandPalette('dark');
    assert.notEqual(lightPalette.bg, darkPalette.bg);
    assert.equal(darkPalette.accent, '#D9B779');
    assert.equal(darkPalette.burgundy, '#7C1D2E');

    const defaultSvg = buildConceptIconSvgString('cinematic-c', 'dark');
    assert.ok(defaultSvg.includes('#D9B779'));
    assert.ok(defaultSvg.includes('#7C1D2E'));
    assert.ok(defaultSvg.includes('L27.7 20L18.9 24.4Z'));

    const monoLightSvg = buildConceptIconSvgString('cinematic-c', 'monochrome-light');
    assert.ok(monoLightSvg.includes('#F5F1E9'));
    assert.ok(monoLightSvg.includes('#0B0C10'));
    assert.equal(monoLightSvg.includes('#D9B779'), false);
  });
});
