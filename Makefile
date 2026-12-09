.PHONY: start start-backend start-frontend lint typecheck test e2e verify

start:
	@echo "Iniciando backend (http://localhost:8000) e frontend SSR (http://localhost:4000)..."
	@bash -c '\
		set -e; \
		trap "kill 0" EXIT INT TERM; \
		(cd backend && uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000) & \
		(cd frontend && npm run build && BACKEND_ORIGIN=http://localhost:8000 npm run serve:ssr:lamed-frontend) & \
		wait \
	'

start-backend:
	cd backend && uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

start-frontend:
	cd frontend && npm run build && BACKEND_ORIGIN=http://localhost:8000 npm run serve:ssr:lamed-frontend

lint:
	cd backend && uv run ruff check .
	cd frontend && npm run lint

typecheck:
	cd backend && uv run mypy app scripts/backfill_v2.py
	cd frontend && npm run typecheck

test:
	cd backend && uv run pytest
	cd frontend && npm run test:ci

e2e:
	cd frontend && CI=true HOME=/tmp npm run build && npm run e2e

verify: lint typecheck test
