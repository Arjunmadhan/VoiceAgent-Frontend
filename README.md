# Doorline Web

Doorline Web is the frontend for Doorline's property discovery and viewing platform. It connects to the FastAPI backend in the separate `Voice-backend` project.

## Technology stack

These are the versions resolved in [package-lock.json](package-lock.json). Use `npm ci` to install the same dependency versions.

| Technology | Locked version | Role |
| --- | --- | --- |
| Next.js | 16.5.2 | App Router, page layout, and production build |
| React | 19.3.1 | Components and interactive state |
| React DOM | 19.3.1 | Browser rendering |
| TypeScript | 5.9.3 | Type checking and typed API contracts |
| Node.js type definitions | 22.20.8 | Development types for Node.js |
| React type definitions | 19.3.4 | Development types for React |
| React DOM type definitions | 19.3.0 | Development types for React DOM |

The installed Next.js package requires **Node.js 20.9.0 or later**. The local environment used for verification reported **Node.js 23.1.0** and **npm 11.1.0**. The interface uses project CSS with DM Sans, Instrument Serif, and Noto Sans Tamil.

## Run locally

1. Start the [Doorline API](../Voice-backend/README.md). It listens on `http://localhost:8000` by default.
2. From `Voice-frontend`, prepare the frontend environment and start the development server.

```cmd
if not exist .env.local copy .env.example .env.local
npm ci
npm run dev
```

Open [Doorline at localhost:3000](http://localhost:3000).

| Configuration | Local value |
| --- | --- |
| Frontend `NEXT_PUBLIC_API_URL` | `http://localhost:8000`, the URL the browser uses to reach FastAPI |
| Backend `FRONTEND_ORIGIN` | `http://localhost:3000`, the web app origin permitted by FastAPI |

Keep Gemini and Sarvam credentials in the backend environment. The frontend sends requests to FastAPI for chat, speech, and property search.

## Workspaces

| Role | What you can do |
| --- | --- |
| Buyer | Start, pin, or delete conversations. Search by typing or dictating. Browse property photos and videos, request a viewing, and check its status. |
| Property owner | Create and edit rental, sale, and land listings. Preview, add, or remove media. Manage one-time and repeating viewing times, viewing approvals, and callback requests. |
| Super admin | Edit, test, and publish assistant instructions and knowledge base articles. Import Word, PDF, or text. Review listings, support enquiries, and estimated AI usage by provider and model. |

The app opens the appropriate workspace after sign-in. Buyers and owners choose their role during registration. Super admin access uses the mobile number configured as `ADMIN_PHONE` in the backend. Use **Set or reset password** to initialize that account.

## Voice and search flow

The microphone uses the browser's MediaRecorder API. When recording stops, the frontend sends the audio to the backend transcription endpoint. The transcript can be reviewed or sent as a chat message. Microphone access requires browser permission and a secure origin such as HTTPS or localhost.

The frontend renders the assistant responses and property cards returned by FastAPI. The backend runs the LangChain tool calls, provider fallback, SQL filters, and pgvector ranking. See the [backend README](../Voice-backend/README.md) for search, provider configuration, temperatures, and cost calculations.

## Project structure

| Path | Responsibility |
| --- | --- |
| [app/layout.tsx](app/layout.tsx) | Root layout, metadata, and shared styles |
| [app/page.tsx](app/page.tsx) | Session restoration and role-based workspace routing |
| [components/auth](components/auth) | Sign-in, registration, OTP verification, and password setup |
| [components/chat-workspace.tsx](components/chat-workspace.tsx) | Buyer conversations and history navigation |
| [components/chat.tsx](components/chat.tsx) | Chat composer, property results, and viewing requests |
| [components/owner.tsx](components/owner.tsx) | Owner portfolio and request management |
| [components/admin.tsx](components/admin.tsx) | Admin navigation, AI usage, and content management |
| [lib/client.ts](lib/client.ts) and [lib/auth.ts](lib/auth.ts) | Typed API requests and session handling |
| [lib/voice.ts](lib/voice.ts) | Recording, audio preparation, and transcription requests |
| [styles](styles) | Central palette in \`colors.css\`, shared theme tokens, and styles grouped by workspace |
| [public/doorline-logo.png](public/doorline-logo.png) | Shared Doorline logo and browser tab icon |

## Check and build

Run the type check and production build from the frontend directory.

```cmd
npm run typecheck
npm run build
```

Start the production build with `npm run start`. Set `NEXT_PUBLIC_API_URL` for the target environment before building so the browser can reach the correct API.
