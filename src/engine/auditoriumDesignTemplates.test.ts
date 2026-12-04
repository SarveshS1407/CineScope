import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDITORIUM_DESIGN_TEMPLATES,
  cycleAuditoriumDesignTemplate,
  getAuditoriumDesignTemplateById,
  isAllowedPosterProxyUrl,
  resolveWebglPosterSrc,
  selectAuditoriumDesignTemplate,
} from './auditoriumDesignTemplates';

test('defines 6 genuinely distinct 3D auditorium design templates', () => {
  assert.equal(AUDITORIUM_DESIGN_TEMPLATES.length, 6);
  const ids = new Set(AUDITORIUM_DESIGN_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 6);
  const styles = new Set(AUDITORIUM_DESIGN_TEMPLATES.map((t) => t.architecturalStyle));
  assert.equal(styles.size, 6);
});

test('selectAuditoriumDesignTemplate assigns format- and venue-appropriate themes deterministically', () => {
  assert.equal(
    selectAuditoriumDesignTemplate({ cinemaName: 'PVR Palazzo', format: 'IMAX 2D', screenName: 'IMAX' }).id,
    'imax-obsidian',
  );
  assert.equal(
    selectAuditoriumDesignTemplate({ cinemaName: 'PVR: Luxe Phoenix Marketcity', format: '2D', screenName: 'Luxe 2' }).id,
    'luxury-gold',
  );
  assert.equal(
    selectAuditoriumDesignTemplate({ cinemaName: 'INOX Marina Mall', format: 'Dolby Atmos', screenName: 'Audi 3' }).id,
    'dolby-midnight',
  );
  assert.equal(
    selectAuditoriumDesignTemplate({ cinemaName: 'PVR Sathyam Royapettah', format: '2D', screenName: 'Sathyam' }).id,
    'art-deco-royal',
  );

  // Same hall always maps to the same template
  const a = selectAuditoriumDesignTemplate({ cinemaName: 'AGS Cinemas', auditoriumId: 'aud-1', screenName: 'Screen 1' });
  const b = selectAuditoriumDesignTemplate({ cinemaName: 'AGS Cinemas', auditoriumId: 'aud-1', screenName: 'Screen 1' });
  assert.equal(a.id, b.id);
});

test('cycleAuditoriumDesignTemplate wraps smoothly forward and backward', () => {
  const first = AUDITORIUM_DESIGN_TEMPLATES[0].id;
  const last = AUDITORIUM_DESIGN_TEMPLATES[AUDITORIUM_DESIGN_TEMPLATES.length - 1].id;
  assert.equal(cycleAuditoriumDesignTemplate(last, 'next').id, first);
  assert.equal(cycleAuditoriumDesignTemplate(first, 'prev').id, last);
  assert.equal(getAuditoriumDesignTemplateById('unknown-id').id, first);
});

test('poster proxy allowlist allows trusted HTTPS movie CDNs and blocks SSRF vectors', () => {
  assert.equal(isAllowedPosterProxyUrl('https://image.tmdb.org/t/p/w500/abc.jpg'), true);
  assert.equal(isAllowedPosterProxyUrl('https://cdn.district.in/movies/poster.webp'), true);
  assert.equal(isAllowedPosterProxyUrl('https://b.zmtcdn.com/data/poster.png'), true);

  // Reject HTTP, localhost, private IPs, credentials, and unknown domains
  assert.equal(isAllowedPosterProxyUrl('http://image.tmdb.org/t/p/w500/abc.jpg'), false);
  assert.equal(isAllowedPosterProxyUrl('https://localhost/secret.png'), false);
  assert.equal(isAllowedPosterProxyUrl('https://127.0.0.1/secret.png'), false);
  assert.equal(isAllowedPosterProxyUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedPosterProxyUrl('https://user:pass@image.tmdb.org/a.jpg'), false);
  assert.equal(isAllowedPosterProxyUrl('https://evil.example.com/poster.jpg'), false);

  assert.equal(resolveWebglPosterSrc('/posters/local.jpg'), '/posters/local.jpg');
  assert.equal(
    resolveWebglPosterSrc('https://image.tmdb.org/t/p/w500/abc.jpg'),
    '/api/poster-proxy?url=https%3A%2F%2Fimage.tmdb.org%2Ft%2Fp%2Fw500%2Fabc.jpg',
  );
  assert.equal(resolveWebglPosterSrc('https://evil.example.com/a.jpg'), null);
});
