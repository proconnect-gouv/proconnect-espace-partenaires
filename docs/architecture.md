# Architecture Documentation

## Overview

The project consists of three main components:

1. Next.js Frontend - User interface and client-side logic
2. Next.js API - Backend proxy and session management

## Component Architecture

```
└── src/                    # Next.js Frontend & API
    ├── pages/
    │   ├── api/           # Next.js API Routes
    │   │   ├── apps/      # OIDC Client management
    │   │   └── auth/      # Authentication
    │   └── apps/          # Frontend pages
    ├── components/        # React components
    └── lib/              # Shared utilities
```

## Next.js Frontend

### Core Features

- React-based UI with @codegouvfr/react-dsfr
- Client-side state management
- Form handling and validation
- Compile-time Markdown rendering of files in `src/pages/docs`

### State Management

- Per-page React state
- No global state store
- Optimistic updates
- Debounced saves

## Next.js API

### Responsibilities

- Session management with NextAuth.js
- Request authentication
- Proxy to api-partenaires
- Error handling

### Routes

- `/api/apps/*` - OIDC client management
- `/api/auth/*` - Authentication endpoints

### Security

- Server-side sessions
- Protected routes
- Request validation
- Error boundaries

## api-partenaires Service

### Core Features

- MongoDB access layer
- Simple, auditable code with 100% test coverage

### Data Model

The data model is strictly enforced by Pydantic models, see `pcdbapi/main.py`.

### Security

- ProConnect access token (`Authorization: Bearer`), introspected with the ProConnect federation
- HMAC-SHA256 request signing with `?email=` when the person has no access token, or when api-partenaires cannot verify it
- Email-based access control
- Timestamp validation (5-min window)

### API Endpoints

- `GET /api/oidc_clients` - List clients
- `GET /api/oidc_clients/{id}` - Get client
- `POST /api/oidc_clients` - Create client
- `PATCH /api/oidc_clients/{id}` - Update client

## Authentication Flow

1. User -> Next.js Frontend
   - OIDC authentication via ProConnect

2. Next.js Frontend -> Next.js API
   - NextAuth.js session management
   - HTTP-only session cookie
   - Protected routes

3. Next.js API -> api-partenaires
   - The person's ProConnect access token as `Bearer`, refreshed with its `refresh_token` in the NextAuth.js `session` callback
   - Before each call, `GET /api/me` with that token: a 200 sends the call with the token, `invalid_token` or a failed refresh signs the person out with a message on `/login`
   - Otherwise request signing with HMAC-SHA256 and `?email=`, also as a retry when the call with the token is refused (401, or 503 `Identity provider unavailable`)
   - Timestamp validation (5-min window) on signed requests
   - Email ownership validation
   - Data validation
