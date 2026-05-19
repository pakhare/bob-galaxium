# AGENTS.md

This file provides guidance to agents when working with code in this repository.

- Root has no unified package/task runner; backend and frontend commands must be run from their own directories.
- Backend startup seeds `booking_system_backend/booking.db` on every app lifespan start via `init_db()` + `seed()` in `booking_system_backend/server.py`; tests explicitly monkeypatch `seed()` off.
- Backend exposes REST and MCP from the same `booking_system_backend/server.py`; if you change service signatures, update both FastAPI endpoints and `@mcp.tool()` wrappers.
- Backend business logic returns `schemas.ErrorResponse` objects instead of raising HTTP errors for domain failures; REST tests expect HTTP 200 with `success: false`.
- Booking requires both `user_id` and matching `name`; mismatched names return `NAME_MISMATCH`, so frontend/user flows must preserve the registered name exactly.
- Backend single-test runs: `cd booking_system_backend && pytest tests/test_services.py -k test_book_flight_success` or `pytest tests/test_rest.py::TestBookEndpoint::test_book_flight_success`.
- Backend tests rely on direct module imports by mutating `sys.path` in `tests/conftest.py`; keep backend imports root-relative (`from models import ...`), not package-qualified.
- Frontend build is not just Vite: `cd booking_system_frontend && npm run build` runs `tsc -b` before `vite build`.
- Frontend has no test runner configured; only lint/build are available from `booking_system_frontend/package.json`.
- Frontend API base URL is `VITE_API_URL` with fallback `http://localhost:8080`; backend routes are mounted at root (`/flights`, `/book`, etc.), not under `/api`.
- Frontend handles business errors by inspecting payloads with `isErrorResponse()` because backend often returns 200 on failures; do not assume thrown exceptions for invalid bookings/users.
- Logged-in user state is persisted in localStorage key `galaxium_user` inside `src/hooks/useUser.tsx`; booking and bookings pages depend on that context.
- Common UI components are typically imported from the barrel `booking_system_frontend/src/components/common/index.ts`; layout components are imported directly from their files.
- Existing frontend code uses semicolons and `import type` for type-only imports; backend code uses simple root-level imports and minimal typing without package namespaces.