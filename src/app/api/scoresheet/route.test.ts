import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST, OPTIONS } from './route';
import { transcribeScoresheet } from '@/server/scoresheet';
vi.mock('@/server/scoresheet', async original => ({ ...await original<typeof import('@/server/scoresheet')>(), transcribeScoresheet: vi.fn() }));
const image = 'data:image/jpeg;base64,' + Buffer.from([255,216,255, ...Array(120).fill(0)]).toString('base64');
let count = 0;
function req(body: unknown, origin = 'capacitor://localhost') { return new Request('https://chess-school-trainer.vercel.app/api/scoresheet', { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-vercel-forwarded-for': `test-${count++}` }, body: JSON.stringify(body) }); }
beforeEach(() => { vi.stubEnv('SCORESHEET_SCAN_ENABLED', '1'); });
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it('allows the native app and website but requires explicit photo consent', async () => {
  vi.mocked(transcribeScoresheet).mockResolvedValue({ event: '', white: '', black: '', round: '', board: '', result: '*', cells: [{ text: 'e4', status: 'clear' }] });
  expect(OPTIONS(req({})).status).toBe(204);
  expect((await POST(req({ image, consent: false }))).status).toBe(400); expect(transcribeScoresheet).not.toHaveBeenCalled();
  const response = await POST(req({ image, consent: true })); expect(response.status).toBe(200);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('capacitor://localhost'); expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect((await response.json()).reading.cells[0].text).toBe('e4');
});
it('does not call AI for disallowed origins, disabled service, malformed images or oversized bodies', async () => {
  expect((await POST(req({ image, consent: true }, 'https://unrelated.example'))).status).toBe(403);
  expect((await POST(req({ image: 'data:image/svg+xml;base64,AAAA', consent: true }))).status).toBe(422);
  const huge = req({ image, consent: true }); huge.headers.set('content-length', '9000000'); expect((await POST(huge)).status).toBe(422);
  vi.stubEnv('SCORESHEET_SCAN_ENABLED', '0'); expect((await POST(req({ image, consent: true }))).status).toBe(503);
  expect(transcribeScoresheet).not.toHaveBeenCalled();
});
