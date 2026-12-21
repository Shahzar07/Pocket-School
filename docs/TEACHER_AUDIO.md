# Teacher narration

The application authenticates requests to `/api/ai/audio`. Select a speech provider on the server. No student installs a voice pack.

## Run Kokoro for English

For a host running Next.js and Docker together, put a fresh random token (for example, the output of `openssl rand -hex 32`) in `KOKORO_API_KEY` in the untracked `.env.local` file. Set `KOKORO_SPEECH_URL=http://127.0.0.1:8880/v1/audio/speech` there.

Run `docker compose --env-file .env.local -f compose.voice.yml up -d` and restart Next.js. The CPU image downloads model assets on first launch. Check the logs and allow time for warm-up. The example tracks the upstream CPU image. Pin a tested digest before a production release.

For a serverless deployment, run [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) on a separate persistent host. Use a private authenticated HTTPS URL ending in `/v1/audio/speech`. Keep port 8880 private. Configure the same token on both servers. Kokoro has no per-utterance API fee when self-hosted. Compute, bandwidth and storage may cost money.

## Behaviour and checks

- English single-speaker requests go to the configured Kokoro host. Without that URL, the existing Gemini configuration handles them. Translated narration and two-person revision podcasts still require Gemini.
- Keep the service close to the portal. Measure the first clip and the next clip under expected classroom load. A slow or failed request should leave a readable transcript or captions. Check the service authentication and capacity if requests hit the 25-second timeout.
- In an authenticated session, play the same reply twice, interrupt it and start another reply. Check that no stale audio resumes. Verify that ET Maths uses am_fenrir, ET Physics uses am_michael and the default lesson voice uses af_heart.
- Test the failure path by stopping the local service. Verify that the player offers a retry and the chat remains readable. Restart the service and try again.
- Run `node --import tsx --test lib/speech/*.test.ts` and `npm run typecheck` before release.
