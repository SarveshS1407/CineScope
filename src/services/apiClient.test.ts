import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiResponseError, parseJsonApiResponse } from './apiClient';

test('parseJsonApiResponse parses valid application/json payload', async () => {
  const res = new Response(JSON.stringify({ ok: true, seats: 120 }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
  const data = await parseJsonApiResponse<{ ok: boolean; seats: number }>(res, {
    endpoint: '/api/district-mcp/shows/123/456/seats',
  });
  assert.equal(data.ok, true);
  assert.equal(data.seats, 120);
});

test('parseJsonApiResponse safely intercepts HTTP 200 HTML SPA fallback instead of throwing SyntaxError', async () => {
  const html = '<!doctype html><html lang="en"><head><title>CineScope</title></head><body></body></html>';
  const res = new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

  await assert.rejects(
    () =>
      parseJsonApiResponse(res, {
        endpoint: '/api/shows/unknown/seats',
        fallbackErrorMessage: 'Unable to load auditorium seat inventory.',
      }),
    (err: unknown) => {
      assert.ok(err instanceof ApiResponseError);
      assert.equal(err.isHtmlFallback, true);
      assert.equal(err.status, 200);
      assert.ok(!err.message.includes('<!doctype'));
      assert.ok(!err.message.includes('Unexpected token'));
      return true;
    },
  );
});

test('parseJsonApiResponse detects HTML even when content-type header is missing', async () => {
  const res = new Response('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', {
    status: 502,
  });

  await assert.rejects(
    () =>
      parseJsonApiResponse(res, {
        endpoint: '/api/district-mcp/discover?city=Chennai',
      }),
    (err: unknown) => {
      assert.ok(err instanceof ApiResponseError);
      assert.equal(err.isHtmlFallback, true);
      assert.equal(err.status, 502);
      return true;
    },
  );
});

test('parseJsonApiResponse handles empty response safely', async () => {
  const res = new Response('', {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

  await assert.rejects(
    () =>
      parseJsonApiResponse(res, {
        endpoint: '/api/bootstrap',
        fallbackErrorMessage: 'Catalog empty.',
      }),
    (err: unknown) => {
      assert.ok(err instanceof ApiResponseError);
      assert.equal(err.message, 'Catalog empty.');
      return true;
    },
  );
});

test('parseJsonApiResponse handles malformed JSON safely', async () => {
  const res = new Response('{"seats": [1, 2,', {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

  await assert.rejects(
    () =>
      parseJsonApiResponse(res, {
        endpoint: '/api/district-mcp/shows/1/2/seats',
        fallbackErrorMessage: 'Seat data unreadable.',
      }),
    (err: unknown) => {
      assert.ok(err instanceof ApiResponseError);
      assert.equal(err.message, 'Seat data unreadable.');
      return true;
    },
  );
});

test('parseJsonApiResponse surfaces server JSON error message on 4xx/5xx status', async () => {
  const res = new Response(JSON.stringify({ error: 'Show not found or cancelled.' }), {
    status: 404,
    headers: { 'content-type': 'application/json' },
  });

  await assert.rejects(
    () =>
      parseJsonApiResponse(res, {
        endpoint: '/api/shows/missing/seats',
      }),
    (err: unknown) => {
      assert.ok(err instanceof ApiResponseError);
      assert.equal(err.status, 404);
      assert.equal(err.message, 'Show not found or cancelled.');
      return true;
    },
  );
});
