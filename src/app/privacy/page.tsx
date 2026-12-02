export const metadata = { title: "Privacy Policy — Chess Quest" };

export default function Privacy() {
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-4 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy Policy</h1>
      <p className="text-mute">Effective 2 December 2026</p>
      <p>Chess Quest stores your chess study data on your device. Optional scoresheet recognition sends only the photo you choose for processing after you give consent. We do not sell personal data.</p>
      <h2 className="mt-2 text-lg font-semibold">What stays on your device</h2>
      <p>Everything you create in Chess Quest is stored only on the device or browser you use: the exercises you import, your solving history, your review schedule, your profile details and your settings. These local records are not sent with a scoresheet recognition request. There is no advertising or tracking in this feature.</p>
      <h2 className="mt-2 text-lg font-semibold">Files you import</h2>
      <p>Exercise files and PGN games are read locally. A scoresheet photo is kept locally unless you explicitly choose “Read scoresheet.”</p>
      <h2 className="mt-2 text-lg font-semibold">Optional scoresheet recognition</h2>
      <p>Before recognition, the app asks for permission to send the selected photo to OpenAI through Vercel AI Gateway. The photo can include player names, signatures and handwritten moves. Camera metadata is removed when the app prepares the image. You can cancel without uploading.</p>
      <p>Chess Quest does not write the uploaded image or returned transcription to server storage or application logs. Requests require zero-data-retention routing; if that service is unavailable, the request fails rather than silently using a different retention policy. Vercel and the model provider process request metadata for security, billing and service operation. See <a href="https://vercel.com/docs/ai-gateway/security-and-compliance/zdr">Vercel’s retention policy</a> and <a href="https://openai.com/policies/privacy-policy/">OpenAI’s privacy policy</a>.</p>
      <p>The returned draft and original photo are saved on the device where you imported them. Game backups include move readings, but the photo must be downloaded separately. Recognition may be inaccurate; you control corrections and verification. The chess engine runs on your device.</p>
      <h2 className="mt-2 text-lg font-semibold">Partner links</h2>
      <p>If you choose to share a partner session, the position and the notes you typed are encoded inside the link itself. The link is only as private as the way you send it. Nothing is stored on a server.</p>
      <h2 className="mt-2 text-lg font-semibold">Deleting your data</h2>
      <p>Use “Reset progress” in Profile and “Remove” in Import, or delete the app or clear the site&apos;s data in your browser. That removes everything.</p>
      <h2 className="mt-2 text-lg font-semibold">Changes</h2>
      <p>If this policy changes, the new version will be posted on this page with a new effective date.</p>
    </article>
  );
}
