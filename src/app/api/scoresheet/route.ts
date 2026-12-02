import { boundedBody, transcribeScoresheet, validatePhoto } from '@/server/scoresheet';
export const runtime = 'nodejs';
export const maxDuration = 90;
const rate = new Map<string, { count: number; until: number }>();
let active = 0;
function cors(request: Request) {
  const origin = request.headers.get('origin');
  const own = new URL(request.url).origin;
  if (!origin || ![own, 'https://chess-school-trainer.vercel.app', 'capacitor://localhost'].includes(origin)) return null;
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin', 'Cache-Control': 'no-store' };
}
export function OPTIONS(request: Request) { const headers = cors(request); return new Response(null, { status: headers ? 204 : 403, headers: headers || {} }); }
export async function POST(request: Request) {
  const headers = cors(request);
  if (!headers) return Response.json({ error: 'Open photo import in Chess Quest.' }, { status: 403 });
  const reply = (error: string, status: number) => Response.json({ error }, { status, headers });
  if (process.env.SCORESHEET_SCAN_ENABLED !== '1') return reply('Photo reading is not enabled yet. You can still import a PGN or keep this photo and try again later.', 503);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply('Choose a photo using the scoresheet importer.', 415);
  const now = Date.now();
  for (const [k, v] of rate) if (v.until <= now) rate.delete(k);
  const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || 'unknown';
  const bucket = rate.get(ip) || { count: 0, until: now + 15 * 60_000 };
  if (bucket.count >= 5 || active >= 2 || rate.size >= 2000) return reply('Too many photos are being read. Please wait a few minutes and retry.', 429);
  bucket.count++; rate.set(ip, bucket); active++;
  try {
    const body = await boundedBody(request);
    if (body.consent !== true) return reply('Confirm that you want to send this photo for handwriting recognition.', 400);
    const image = validatePhoto(body.image);
    const reading = await transcribeScoresheet(image, request.signal);
    return Response.json({ reading }, { headers });
  } catch (e) {
    return reply(e instanceof Error && e.name !== 'TimeoutError' && e.name !== 'AbortError' ? e.message : 'The reading timed out. Your photo is still on this device; try again.', 422);
  } finally { active--; }
}
