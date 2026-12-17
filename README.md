# Request Workflow

A small full-stack Next.js application for creating and reviewing requests through a controlled status workflow.

## Requirements

- Node.js 20.9 or newer
- npm

## Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The UI lets you switch between the Creator and Reviewer roles.

For a production build:

```bash
npm run build
npm run start
```

Run static analysis and automated tests with:

```bash
npm run lint
npm test
```

## Workflow

The supported status transitions are:

- `Draft -> Submitted` by a Creator
- `Submitted -> Approved` by a Reviewer
- `Submitted -> Rejected` by a Reviewer
- `Draft`, `Submitted`, or `Rejected -> Cancelled` by the Creator who owns the request

Approved requests cannot be cancelled. Terminal transitions cannot be repeated.

## API

All API requests require:

```http
x-user-role: Creator | Reviewer
x-user-id: a non-empty user identifier
```

The UI uses `creator-1` and `reviewer-1` as example identities.

### List requests

```http
GET /api/requests
```

### Create a draft

```http
POST /api/requests
Content-Type: application/json

{
  "title": "Procurement approval",
  "description": "Approve a new laptop purchase."
}
```

The title and description are trimmed and must contain 1-120 and 1-1000 characters respectively.

### Get one request

```http
GET /api/requests/:id
```

### Apply a transition

```http
POST /api/requests/:id/transition
Content-Type: application/json

{
  "action": "submit"
}
```

Supported actions are `submit`, `approve`, `reject`, and `cancel`.

## Error responses

Errors use a structured body:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "A Draft request cannot be approved."
  }
}
```

Common codes are `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `NOT_FOUND`, `INVALID_TRANSITION`, and `INTERNAL_ERROR`.

The corresponding HTTP status codes are:

- `401` for missing or invalid role/user headers
- `403` for a valid actor without permission
- `400` for invalid JSON or payload fields
- `404` for an unknown request
- `409` for an invalid workflow transition
- `500` for unexpected server errors

## Design and assumptions

- This is a local demonstration. Requests are stored in memory and reset whenever the server process restarts.
- The application does not implement real authentication. Role and user identity are supplied through `x-user-role` and `x-user-id` headers (which clients can modify) so the local demo runs with zero external infrastructure. In production, actor identity and roles must be derived from a verified server-side session or signed token.
- The `x-user-id` header identifies the actor. Creators can only view and modify requests they created, whereas Reviewers can view all requests to approve or reject submitted items.
- API route handlers validate inputs with Zod. The centralized `getNextStatus` function and visibility/ownership guards in `src/lib/request-workflow.ts` own transition and role rules.
- The request store delegates state changes and read visibility to the workflow module, keeping persistence and business rules separate.
- `npm test` compiles the TypeScript workflow modules, API route handlers, and test suites into `.test-dist` and runs Node's built-in test runner (`node --test`), supporting Node.js 20.9 and newer without extra test framework dependencies.
- In a deployed multi-instance environment, the in-memory store would need to be replaced by a shared database.
