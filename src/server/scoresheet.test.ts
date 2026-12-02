import { afterEach, expect, it, vi } from 'vitest';
import { transcribeScoresheet } from './scoresheet';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('requires consented-image processing to use the fixed provider with zero retention and keeps uncertainty', async () => {
  vi.stubEnv('VERCEL_OIDC_TOKEN', 'test-project-token');
  const reading = { event: '', white: '', black: '', round: '', board: '', result: '*', rows: [{ number: 1, white: { text: 'e4', status: 'clear' }, black: { text: 'e5', status: 'uncertain' } }] };
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reading) } }] })));
  vi.stubGlobal('fetch', request);
  const result = await transcribeScoresheet('data:image/jpeg;base64,fixture', new AbortController().signal);
  expect(result.cells[1]).toEqual({ text: 'e5', status: 'uncertain' });
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe('https://ai-gateway.vercel.sh/v1/chat/completions');
  expect(JSON.parse(options.body)).toMatchObject({ model: 'openai/gpt-5.4-mini', store: false, providerOptions: { gateway: { only: ['openai'], zeroDataRetention: true } }, response_format: { type: 'json_schema', json_schema: { strict: true } } });
});

it('does not retry without zero retention when the provider refuses the request', async () => {
  vi.stubEnv('VERCEL_OIDC_TOKEN', 'test-project-token');
  const request = vi.fn().mockResolvedValue(new Response('private provider diagnostics', { status: 403 }));
  vi.stubGlobal('fetch', request);
  await expect(transcribeScoresheet('photo', new AbortController().signal)).rejects.toThrow('needs account setup');
  expect(request).toHaveBeenCalledTimes(1);
});

it('rejects a truncated transcription instead of accepting its partial JSON', async () => {
  vi.stubEnv('VERCEL_OIDC_TOKEN', 'test-project-token');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '{}' } }] }))));
  await expect(transcribeScoresheet('photo', new AbortController().signal)).rejects.toThrow('reading was incomplete');
});
