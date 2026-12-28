# Learning data and AI controls

The reader, editor, tests, drafts, exports and five-level tutor work without AI or a login. No analytics are included. The static host still receives ordinary asset requests. Opening a publisher or policy link visits that site.

## Optional learning accounts

`eyes.study.v1` holds guest survey choices and attempt metadata including time, question identifier, confidence, assistance and result. Quiz answers, private explanations and independent code are not saved in that log. The guest reader and workshop keys below remain separate.

If configured, signing in takes you to GitHub via Supabase. These providers receive login and connection information. A temporary verifier lives in session storage during the redirect. Account sessions stay in memory until sign-out, expiry or reload. No model keys are synced or saved. [Provider session behavior](https://supabase.com/docs/guides/auth/sessions) means an issued access token may remain valid until expiry after sign-out. Use a trusted browser.

Choose whether to merge guest progress. Sync uploads preferences, saved article and project snapshots, workshop text and attempt history. Synced drafts include all fields you wrote. Never enter credentials in draft fields. Saved project snapshots may include suggested project text. No sandbox code, tutor exchanges, private explanations or key inputs are included. Account editor saves download code locally. Sync manually before leaving. Account deletion removes the Supabase login and profile. It leaves GitHub, guest storage and downloaded files intact. Provider retention policies can apply to service logs or backups. See [sync and conflict behavior](ADAPTIVE.md#optional-sync-setup).

## Local data

The daily studio uses `eyes.studio.v1` for a guest's session length, latest session attempt IDs, goal, display and sound options, self-reported completed projects and any independent solutions they explicitly keep. Use Remove local copy in Saved to forget a solution. No code is automatically uploaded. The optional account view keeps these extra studio fields in memory only and offers code download instead. Existing attempts and drafts still follow the account rules above.

Practice history and the calendar derive from local activity dates and recorded work. The app sends no engagement analytics. The optional reminder is an in-app notice only, with no background scheduler, push permission or email. The milestone sound is generated locally on request. Sound and reminders default to off. The motion switch respects the operating system's reduced-motion setting.

The existing `eyes.reader.v1` key holds interests, theme and bookmarks. Workshop answers and the original project snapshot use `eyes.workshop.v1`. Explicit editor saves use `eyes.code.<exercise>`. Up to 30 accepted idea selections use `eyes.plan.v1` with the article URL, headline and date. Changing the article metadata or prompt version invalidates the match. Keep private information and credentials out of these inputs. Local browser data is unencrypted, accessible to other users of the same browser profile and scripts on this origin. Clear site data to remove it. Reset editor changes the editor buffer. Save again to replace a saved version. Markdown and code downloads stay on the user's device until removed.

## Experimental bring-your-own-key (BYOK) provider

AI starts off. Enable it for the current view and supply a personal Groq API key only if you choose. Each explicit submission sends a direct HTTPS POST to [Groq Chat Completions](https://console.groq.com/docs/api-reference) using `openai/gpt-oss-20b`. The password input is cleared at submission or page exit. The key is used in a request header and is never intentionally saved, included in prompts, printed, or sent to the exercise frame. Browser tools, extensions or a compromised origin can still see active requests. Use only a personal key with appropriate provider limits and avoid shared devices. Disable the checkbox to cancel a pending request. An already transmitted request cannot be recalled.

- Discovery sends a registered publisher name, recognized topic, synthetic record type and fixed choices. Article markup, raw headlines, URLs and instructions are excluded.
- Coaching sends the public exercise, skill level, hint level and failing fixture inputs and expected values. Raw output, errors, workshop notes, saved projects and other browsing data are excluded. A short allowlisted numeric body can be included only after reviewing it and checking the consent box. Changes invalidate approval. Never share sensitive values. The provider also sees ordinary connection metadata such as IP address.

[Groq's structured output documentation](https://console.groq.com/docs/structured-outputs) lists strict schema support for GPT-OSS 20B. [Published Free limits](https://console.groq.com/docs/rate-limits) checked during review were 10 requests/minute, 100/day, 8,000 tokens/minute and 200,000/day. These are provider organization limits subject to change. Verify your own console. The [billing FAQ](https://console.groq.com/docs/billing-faqs) requires a payment method to upgrade. EyesOnDev never enrolls users, changes plans or retries automatically. If you use a paid key, requests may incur charges. No shared key or proxy is enabled. Static hosting cannot securely enforce a shared spending limit.

The app allows one request at a time, three per minute and ten per page lifetime. Context is bounded to 3,000 serialized task characters, with a 512-token completion limit and a 12-second timeout. These client limits reset on reload. They are not account billing controls. Invalid keys, timeouts, schema errors and exhausted quotas leave local tools available. The browser preflight and mock contracts were tested. Live inference, account-specific quotas and suggestion quality were not measured.

[Groq data controls](https://console.groq.com/docs/your-data) describe default inference handling and potential temporary logging for reliability or abuse monitoring for up to 30 days, longer where legally required. Review those controls before sending any data.
