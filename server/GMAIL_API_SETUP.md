# Gmail API setup for Render

The backend sends password-reset and payroll email through the Gmail API over HTTPS. It does not use SMTP, a Gmail password, or an App Password. Teacher registration, profile-update, and approval notices are saved to a MongoDB outbox and sent by a background worker; the save request does not wait for Gmail delivery.

## Google Cloud setup

1. In Google Cloud Console, create/select a project and enable **Gmail API**.
2. Configure the OAuth consent screen and add the Gmail account that will send email as a test user while the app is in testing.
3. Create a **Web application** OAuth client. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI. Keep its client ID and client secret private.
4. Open Google OAuth Playground, open its settings, enable **Use your own OAuth credentials**, and enter that OAuth client's ID and secret.
5. In Step 1, authorize `https://www.googleapis.com/auth/gmail.send` with the Gmail sender account. In Step 2, exchange the authorization code and copy the returned refresh token.
6. If the OAuth consent app remains in Testing, Google can expire refresh tokens after seven days. For ongoing use, configure/publish the consent app appropriately and complete any Google verification requirements shown for your account.

The `GMAIL_SENDER_EMAIL` must be the same Gmail account that granted the OAuth permission, or a sender alias already configured and authorized in that Gmail account.

Outbox messages with temporary delivery or configuration errors remain queued and retry with a capped delay. Invalid requests that Gmail rejects as permanent failures are marked failed. Sent and terminal failed records are retained for 30 days before automatic cleanup.

## Render configuration

In the backend Web Service's Environment settings, set:

- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_SENDER_EMAIL`
- `GMAIL_SENDER_NAME` (optional)
- `CLIENT_URL` to the production Netlify site origin, for example `https://your-site.netlify.app`

Save and deploy the service after setting the variables. Never put OAuth credentials in the Netlify frontend, source control, or a client-side environment variable. The Gmail account's daily sending limits apply.
