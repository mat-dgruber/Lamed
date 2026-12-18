.PHONY: start start-ssr start-backend start-frontend lint typecheck test e2e verify

start:
	@echo "Iniciando backend (http://localhost:8000) e frontend com hot-reload (http://localhost:4200)..."
	@bash -c '\
		set -e; \
		trap "kill 0" EXIT INT TERM; \
		(cd backend && ALLOWED_ORIGIN="$${ALLOWED_ORIGIN:-http://localhost:4200,http://127.0.0.1:4200,https://lamed148.com.br}" uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000) & \
		(cd frontend && npm start -- --proxy-config proxy.conf.json) & \
		wait \
	'

start-ssr:
	@echo "Iniciando backend (http://localhost:8000) e frontend SSR (http://localhost:4000)..."
	@bash -c '\
		set -e; \
		trap "kill 0" EXIT INT TERM; \
		(cd backend && ALLOWED_ORIGIN="$${ALLOWED_ORIGIN:-http://localhost:4000,http://127.0.0.1:4000,http://localhost:4200,https://lamed148.com.br}" uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000) & \
		(cd frontend && npm run build && BACKEND_ORIGIN=http://localhost:8000 npm run serve:ssr:lamed-frontend) & \
		wait \
	'

start-backend:
	cd backend && ALLOWED_ORIGIN="$${ALLOWED_ORIGIN:-http://localhost:4200,http://127.0.0.1:4200,http://localhost:4000,http://127.0.0.1:4000,https://lamed148.com.br}" uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

start-frontend:
	cd frontend && npm start -- --proxy-config proxy.conf.json

lint:
	cd backend && uv run ruff check .
	cd backend && PYTHONPATH=. uv run --frozen lint-imports --no-logo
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

openapi: ## Exportar o contrato OpenAPI 3.1 para docs/api/openapi.json
	cd backend && uv run python -c "import json; from app.main import app; print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))" > ../docs/api/openapi.json

# ai-guides: sandbox ai-jail (guia-ai-jail-sandbox)
jail-setup: ## Instalar e configurar o ai-jail
	@command -v ai-jail >/dev/null || (command -v brew >/dev/null && brew tap akitaonrails/tap && brew trust --formula akitaonrails/tap/ai-jail && brew install ai-jail) || cargo install --locked ai-jail

jail-openclaude: ## Iniciar OpenClaude isolado no sandbox
	@ai-jail openclaude

jail-gemini: ## Iniciar Gemini CLI isolado no sandbox
	@ai-jail gemini

# ai-guides: memória dos agentes (guia-construcao-harness §5)
pull-memory: ## Sincronizar memória global para o repositório local
	@./.claude/sync-claude-memory.sh pull; ./.gemini/sync-memory.sh pull

push-memory: ## Sincronizar memória local para o sistema global
	@./.claude/sync-claude-memory.sh push; ./.gemini/sync-memory.sh push

setup-gemini-hook: ## Instalar pre-commit de auto-staging de memórias
	@cp ".agents/ai-guides/templates/pre-commit-memory.sh" "$$(git rev-parse --git-path hooks)/pre-commit" && chmod +x "$$(git rev-parse --git-path hooks)/pre-commit"

# ai-guides: cobertura (guides/testing/backend)
test-cov: ## Executar testes com relatório de cobertura
	cd backend && uv run pytest tests/ --cov --cov-report=term-missing

test-e2e: ## Executar testes End-to-End com Playwright
	cd ./frontend && npx playwright test
