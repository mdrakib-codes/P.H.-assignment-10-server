# LifeDrop server

Express 5 and TypeScript API using MongoDB/Mongoose, Better Auth, bcrypt, JWT, Zod, Stripe Checkout, Multer, Axios, Helmet, and Express Rate Limit.

## Run locally

1. Install Node.js 20 or later and run `npm install`.
2. Copy `.env.example` to `.env`; replace the JWT and Better Auth secret placeholders with different randomly generated values of at least 32 characters.
3. Set `MONGODB_URI` to a MongoDB URI you control (local or Atlas). The example intentionally leaves it blank; no connection string is supplied.
4. Run `npm run dev`. The API listens on `http://localhost:4000`.
5. Set the frontend's `NEXT_PUBLIC_API_URL` to `http://localhost:4000/api`; configure this API's `CLIENT_URL` to the frontend origin.

`/api/health` does not require MongoDB. Database-backed routes return HTTP 503 until MongoDB is connected; avatar upload and the FAQ chatbot do not require a database. Production requires MongoDB, separate persistent secrets, and explicit HTTPS `CLIENT_URL` and `BETTER_AUTH_URL` values; development generates temporary secrets when they are omitted, so existing sessions will not survive a restart.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection URI; required for account and application data. The example is intentionally blank and production startup requires it. |
| `JWT_SECRET`, `BETTER_AUTH_SECRET` | Different random secrets of at least 32 characters; required in production. |
| `BETTER_AUTH_URL` | Better Auth base URL, normally `http://localhost:4000/api/better-auth` locally; production requires an HTTPS URL. |
| `NODE_ENV`, `PORT` | Runtime mode and API port. |
| `CLIENT_URL`, `CLIENT_ORIGINS` | Allowed frontend origins; `CLIENT_ORIGINS` accepts comma-separated exact origins. Production requires an HTTPS `CLIENT_URL` and HTTPS additional origins. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google OAuth 2.0 web application credentials; set both to enable Google sign-in. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CURRENCY` | Stripe Checkout credentials and webhook verification secret. The client currently supports USD only (`usd`). |
| `IMGBB_API_KEY` | Required to upload the registration avatar; also enables profile image changes. |
| `AI_API_KEY`, `AI_API_URL`, `AI_MODEL` | Optional OpenAI-compatible chatbot provider; without the key, the FAQ response is used. |

## Authentication and roles

Registration and password verification are managed by Better Auth with its MongoDB adapter and bcrypt password hashing. New hashes pre-hash passwords before bcrypt to avoid its 72-byte truncation. Existing bcrypt hashes remain verifiable with bcrypt's original 72-byte behavior for compatibility; a password reset/change flow would be needed to migrate those hashes. Login, registration, and Google-start endpoints are rate-limited. Login uses Better Auth's HttpOnly session cookie alongside the REST API's seven-day `lifedrop-session` JWT cookie. Both remain inaccessible to JavaScript; logout revokes the Better Auth session and clears the JWT. Requests from configured client origins use credentialed CORS. The server loads the account on every protected request, enforces the active/blocked state, and checks roles and ownership independently of the UI.

New registrations are donors. To provision the first administrator, register the account normally, then run:

```powershell
npm run admin:promote -- admin@example.com
```

This command requires a connected database and promotes only an existing account. Administrators can later assign volunteer/admin roles and block or reactivate accounts in the dashboard.

Google sign-in uses the same Better Auth session and exchanges it for the application's HttpOnly JWT after checking the account's active status. New Google users receive the default donor role and complete the required donor profile before the JWT is issued; avatar upload requires the existing `IMGBB_API_KEY`. Configure the Google OAuth web client redirect URI as `http://localhost:4000/api/better-auth/callback/google` locally; for other environments, use `<BETTER_AUTH_URL>/callback/google`. Both Google credentials and a working MongoDB connection are required. If either OAuth credential is missing, the endpoint responds with HTTP 503 and email/password authentication remains available. Better Auth's safe account-linking default requires an existing email/password account to have a verified email before linking; this project does not currently send email-verification messages, so same-email Google sign-in will not auto-link an unverified local account.

## API routes

All routes below are prefixed with `/api`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /health` | Public | Process health |
| `POST /auth/register`, `POST /auth/login` | Public | Create account or start a session |
| `POST /auth/google/start` | Public | Begin Google OAuth and return the provider URL |
| `POST /auth/google/exchange`, `POST /auth/google/complete` | Better Auth session | Exchange a Google session for a LifeDrop JWT or complete first-time donor details |
| `GET /auth/me`, `PATCH /auth/me`, `POST /auth/logout` | Session | Read/update profile or clear the session |
| `GET /donors/search?bloodGroup=&district=&upazila=` | Public | Find active donors in a location |
| `GET /requests` | Public/role-aware | Public and donor views show pending requests; administrators and volunteers can filter all statuses |
| `GET /requests/mine`, `POST /requests` | Session/donor | List or create the signed-in donor's requests |
| `GET /requests/:id`, `PATCH /requests/:id`, `DELETE /requests/:id` | Session/owner or admin | View private details, edit, or delete a request |
| `PATCH /requests/:id/status` | Session | Apply the permitted request lifecycle transition |
| `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id` | Administrator | Dashboard metrics and account management |
| `GET /funding` | Session | Verified contribution history |
| `POST /funding/checkout` | Session | Create a Stripe Checkout session |
| `POST /funding/webhook` | Stripe signature | Record only verified, completed payments |
| `POST /uploads/avatar` | Public, rate-limited | Upload JPEG, PNG, or WebP avatar (5 MB maximum) to ImgBB for registration or profile updates |
| `POST /chatbot` | Public, rate-limited | Donation FAQ or configured AI-backed response |

Request states are `pending → inprogress → done` or `pending → inprogress → canceled`. Another donor can accept a pending request; the requester or assigned donor can complete/cancel it. Volunteers can update request statuses but cannot edit/delete requests or manage accounts. Administrators can manage requests and users; lifecycle transitions remain enforced. List endpoints return all matching records because pagination is not implemented.

## Optional integrations

- **Stripe:** Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_CURRENCY=usd`. For local webhook testing, forward `checkout.session.completed` events to `http://localhost:4000/api/funding/webhook` and put the Stripe CLI signing secret in `.env`. A Checkout redirect is not treated as proof of payment; the signed webhook records the contribution.
- **ImgBB:** Set `IMGBB_API_KEY` for required registration avatars and profile image changes. The public upload endpoint is limited to 10 requests per IP per 15 minutes, validates the file signature, and the key remains server-side.
- **Chatbot AI:** Set `AI_API_KEY`; `AI_API_URL` and `AI_MODEL` support an OpenAI-compatible chat-completions provider. Without a key or when the provider is unavailable, the API explicitly returns a limited FAQ response (`provider: "faq"`). The endpoint is limited to 20 messages per IP per 15 minutes and does not give personalized medical advice.

Without Stripe or ImgBB credentials, the corresponding endpoints return an explicit HTTP 503. No API keys or database credentials are included in source control or client bundles.

## Scripts

- `npm run dev` — run the watch-mode server
- `npm run lint` — strict TypeScript check
- `npm run build` — compile to `dist/`
- `npm test` — build and run focused password, JWT, request authorization/lifecycle, and HTTP smoke tests
- `npm start` — run the compiled server
- `npm run admin:promote -- email` — promote an existing account to administrator
