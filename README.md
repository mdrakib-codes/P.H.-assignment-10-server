# LifeDrop server

Express 5 and TypeScript API using MongoDB/Mongoose, Better Auth, bcrypt, JWT, Zod, Stripe Checkout, Multer, Axios, Helmet, and Express Rate Limit.

## Run locally

1. Install Node.js 20 or later and run `npm install`.
2. Copy `.env.example` to `.env`; provide independent random values of at least 32 characters for `JWT_SECRET` and `BETTER_AUTH_SECRET`.
3. Start MongoDB and set `MONGODB_URI`.
4. Run `npm run dev`. The API listens on `http://localhost:4000`.
5. Set the frontend's `NEXT_PUBLIC_API_URL` to `http://localhost:4000/api`; configure this API's `CLIENT_URL` to the frontend origin.

`/api/health` does not require MongoDB. Database-backed routes return HTTP 503 until MongoDB is connected. Production must provide both secrets; development generates temporary secrets when they are omitted, so existing sessions will not survive a restart.

## Authentication and roles

Registration and password verification are managed by Better Auth with its MongoDB adapter and bcrypt password hashing. The REST API issues a seven-day JWT in the HttpOnly `lifedrop-session` cookie; it is not returned to JavaScript or stored in browser local storage. Requests from the configured client origin use credentialed CORS. The server loads the account on every protected request, enforces the active/blocked state, and checks roles and ownership independently of the UI.

New registrations are donors. To provision the first administrator, register the account normally, then run:

```powershell
npm run admin:promote -- admin@example.com
```

This command requires a connected database and promotes only an existing account. Administrators can later assign volunteer/admin roles and block or reactivate accounts in the dashboard.

## API routes

All routes below are prefixed with `/api`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /health` | Public | Process health |
| `POST /auth/register`, `POST /auth/login` | Public | Create account or start a session |
| `GET /auth/me`, `PATCH /auth/me`, `POST /auth/logout` | Session | Read/update profile or clear the session |
| `GET /donors/search?bloodGroup=&district=&upazila=` | Public | Find active donors in a location |
| `GET /requests` | Public/role-aware | Public and donor views show pending requests; administrators and volunteers can filter all statuses |
| `GET /requests/mine`, `POST /requests` | Session/donor | List or create the signed-in donor's requests |
| `GET /requests/:id`, `PATCH /requests/:id`, `DELETE /requests/:id` | Session/owner or admin | View private details, edit, or delete a request |
| `PATCH /requests/:id/status` | Session | Apply the permitted request lifecycle transition |
| `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id` | Administrator | Dashboard metrics and account management |
| `GET /funding` | Public | Verified contribution history |
| `POST /funding/checkout` | Session | Create a Stripe Checkout session |
| `POST /funding/webhook` | Stripe signature | Record only verified, completed payments |
| `POST /uploads/avatar` | Session | Upload JPEG, PNG, or WebP avatar (5 MB maximum) to ImgBB |
| `POST /chatbot` | Public, rate-limited | Donation FAQ or configured AI-backed response |

Request states are `pending → inprogress → done` or `pending → inprogress → canceled`. Donors can accept a pending request and only the assigned donor can complete/cancel it. Volunteers can update request statuses but cannot edit/delete requests or manage accounts. Administrators can manage requests and users; lifecycle transitions remain enforced.

## Optional integrations

- **Stripe:** Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_CURRENCY=usd`. For local webhook testing, forward `checkout.session.completed` events to `http://localhost:4000/api/funding/webhook` and put the Stripe CLI signing secret in `.env`. A Checkout redirect is not treated as proof of payment; the signed webhook records the contribution.
- **ImgBB:** Set `IMGBB_API_KEY` to enable avatar hosting. The key remains server-side.
- **Chatbot AI:** Set `AI_API_KEY`; `AI_API_URL` and `AI_MODEL` support an OpenAI-compatible chat-completions provider. Without a key or when the provider is unavailable, the API explicitly returns a limited FAQ response (`provider: "faq"`). The endpoint is limited to 20 messages per IP per 15 minutes and does not give personalized medical advice.

Without Stripe or ImgBB credentials, the corresponding endpoints return an explicit HTTP 503. No API keys or database credentials are included in source control or client bundles.

## Scripts

- `npm run dev` — run the watch-mode server
- `npm run lint` — strict TypeScript check
- `npm run build` — compile to `dist/`
- `npm start` — run the compiled server
- `npm run admin:promote -- email` — promote an existing account to administrator
