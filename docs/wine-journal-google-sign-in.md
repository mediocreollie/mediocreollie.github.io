# Wine Journal: Google sign-in rollout

The button is off by default (`GOOGLE_SIGN_IN_ENABLED=false` in `public/wine-journal/index.html`). Keep email/password available and leave the flag off on production until the checks below pass. No live auth settings or data were changed by this branch.

1. Use a Google Cloud OAuth **Web application** client. Configure the consent screen, choose a testing audience and add only authorised test accounts initially. Set the origin to `https://olliewritesthings.com` for production (use the actual staging origin for staging), and copy the exact authorised redirect URI shown by Supabase's Google provider settings.
2. In Supabase Authentication → Providers → Google, configure the client ID and secret directly in the dashboard of the intended environment. Never paste the secret in chat, source or a PR. Add the exact journal return URL (`https://olliewritesthings.com/wine-journal/` in production) to Supabase's permitted redirect URLs as appropriate; don't replace existing allowed URLs.
3. In staging, enable the button and verify a fresh Google account, a verified-email Google identity matching a pre-existing email/password account, a cancelled sign-in, an invitation opened before redirect, and the original email/password path. Confirm that the linked account retains its user ID, journals and reviews, and that an invitation still requires explicit acceptance. For different-email accounts, don't silently merge identities or migrate records.
4. Once verified and approved for launch, enable the flag in the release. Roll back by hiding the button again without changing existing email/password routes or deleting user identities.

Browser smoke tests (mock Supabase; no production data): use Playwright with Chromium and run `node tests/wine-journal-google-smoke.cjs`. These tests do not verify Google's real callback, account linking on the real backend, or production behaviour.

[Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)
