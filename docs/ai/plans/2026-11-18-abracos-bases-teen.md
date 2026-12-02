# Abraços do Lamed: Ranking e Mapa de Bases Teen Implementation Plan

> **Estado atual (2026-11-20):** A implementação da feature foi executada; os checkboxes abaixo preservam o roteiro original de TDD/commits e não representam o status atual de cada etapa. A suíte backend/frontend e o build foram reportados como aprovados durante a execução. Permanecem pendentes de validação operacional: integração real com Firestore/identidade IP no Cloud Run e inspeção runtime dos quatro temas; não realizar deploy como parte deste plano.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expor mapa do Brasil e pódio de bases teen que pediram abraços na rota `/abracos`, com formulário de solicitação público, importador de comentários do YouTube e fila de revisão administrativa em `/admin/abracos`.

**Architecture:** FastAPI backend com rotas públicas/admin e transações atômicas no Firestore (`teen_bases` agregadas e `hug_requests` fila), frontend Angular standalone com Signals, mapa SVG 27 UFs, Podio Moxen reativo portado para Signals/rAF, e widgets KPI na Home e Apoie.

**Tech Stack:** FastAPI, Pydantic, Firestore, Python `unittest`, Angular 19 (Standalone, Signals), Karma / Jasmine (`HttpTestingController`), SCSS com tokens de tema Lamed.

## 1. Contexto e Objetivo Core
O Ministério Lamed envia abraços em vídeo para as bases teen das igrejas parceiras. Este plano constrói o mapa visual por UF e o pódio ordenado por abraços acumulados, com entrada pública auditada e gestão administrativa desacoplada.

## 2. Pre-Mortem & Blast Radius
- **Divergência de contador:** Prevenida por transação Firestore atômica em `POST .../approve` que faz upsert e incremento na mesma operação. Re-aprovação é idempotente.
- **Payload gigante / Spam:** Rate-limit e honeypot bloqueiam envios automatizados.
- **Blast Radius:** Isolado nas rotas `/teen-bases` e coleções `teen_bases`/`hug_requests`. Zero impacto em vídeos, auth ou artigos.

## 3. Matriz de Alternativas
- **Abordagem A (Status Quo / Escolhida):** Read-model `teen_bases` + fila `hug_requests` com transação Firestore.
- **Abordagem B (Lean):** Consulta direta sem agregação. (Descartada: O(N) em todo GET summary excederia cotas Firestore).
- **Abordagem C (Enterprise):** Event stream com Cloud Pub/Sub e Cloud Functions. (Descartada: YAGNI, violaria a restrição de zero novos serviços de infra).

## 4. Contrato de Erro HTTP & Segurança Zero-Trust
- **Contrato de Erro:** Preserva o envelope `HTTPException(status_code, detail=...)` do FastAPI (consistente com a base atual e alinhado ao comentário de `main.py:32`).
- **Zero-Trust & LGPD:** Autenticação admin obrigatória via `Depends(get_admin)` para moderação; `author_name` nunca é exposto publicamente. Segredos em RAM.

## 5. Harness e Artefatos Canônicos
- Especificação canônica em `docs/ai/specs/2026-11-17-abracos-bases-teen-design.md`.
- Plano armazenado em `docs/ai/plans/2026-11-18-abracos-bases-teen.md`.

## Global Constraints
- Piso de cobertura backend: 67% (meta ≥ 80%).
- Piso de cobertura frontend: 39 SUCCESS / 0 FAILED (meta ≥ 80%).
- Invariante de idempotência: Aprovação de `hug_request` via transação Firestore atômica (upsert + `hugs_count += 1`).
- Acessibilidade: WCAG 2.2 AA, APCA Lc ≥ 75 (corpo) / Lc ≥ 60 (títulos), suporte aos 4 temas e `prefers-reduced-motion`.
- Zero segredos novos; PII (`author_name`) omitida de endpoints públicos.

---

### Task 1: Backend Data Models & Core Normalization Service

**Files:**
- Modify: `backend/models.py`
- Create: `backend/services/teen_bases_service.py`
- Create: `backend/tests/test_teen_bases_service.py`

**Interfaces:**
- Produces: `TeenBase`, `HugRequestCreate`, `HugRequest`, `TeenBaseSummary`, `normalize_key(name, city, uf)`

- [x] **Step 1: Write failing test for key normalization and Pydantic models**

```python
# backend/tests/test_teen_bases_service.py
import unittest
from services.teen_bases_service import normalize_key, VALID_UFS
from models import HugRequestCreate, TeenBase

class TestTeenBasesService(unittest.TestCase):
    def test_normalize_key_basic(self):
        key = normalize_key("IBC Jovem", "São Paulo", "SP")
        self.assertEqual(key, "ibc jovem|sao paulo|sp")

    def test_normalize_key_accents_and_spaces(self):
        key = normalize_key("  Geração  Eleita  ", "Ribeirão Prêto ", "sp")
        self.assertEqual(key, "geracao eleita|ribeirao preto|sp")

    def test_valid_ufs_count(self):
        self.assertEqual(len(VALID_UFS), 27)
        self.assertIn("SP", VALID_UFS)

    def test_hug_request_create_validation(self):
        req = HugRequestCreate(
            base_name="IBC Jovem",
            city="São Paulo",
            uf="SP",
            message="Um abraço para nossa base!"
        )
        self.assertEqual(req.uf, "SP")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_teen_bases_service.py`
Expected: FAIL with `ModuleNotFoundError` or `ImportError`.

- [x] **Step 3: Write minimal implementation for models and service**

In `backend/models.py`:
```python
VALID_UFS = {
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
    "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
    "RS", "RO", "RR", "SC", "SP", "SE", "TO"
}

class TeenBase(BaseModel):
    normalized_key: str
    name: str
    city: str
    uf: str
    hugs_count: int = 0
    church: Optional[str] = None
    contact: Optional[str] = None
    first_request_at: Optional[datetime] = None
    last_hug_at: Optional[datetime] = None
    active: bool = True

    class Config:
        from_attributes = True

class HugRequestCreate(BaseModel):
    base_name: str
    city: str
    uf: str
    church: Optional[str] = None
    message: Optional[str] = None
    author_name: Optional[str] = None
    honeypot: Optional[str] = None

    @model_validator(mode='before')
    @classmethod
    def validate_uf_and_message(cls, data: Any) -> Any:
        if isinstance(data, dict):
            uf = (data.get('uf') or '').upper().strip()
            if uf not in VALID_UFS:
                raise ValueError(f"UF inválida: {uf}")
            data['uf'] = uf
            msg = data.get('message')
            if msg and len(msg) > 500:
                raise ValueError("Mensagem excede o limite de 500 caracteres")
        return data

class HugRequest(HugRequestCreate):
    id: str
    status: Literal['pending', 'approved', 'rejected', 'imported'] = 'pending'
    origin: Literal['site', 'youtube', 'manual'] = 'site'
    youtube_comment_id: Optional[str] = None
    youtube_video_id: Optional[str] = None
    created_at: datetime
    resolved_at: Optional[datetime] = None
    resolved_by: Optional[str] = None

class TeenBaseSummary(BaseModel):
    uf_counts: dict[str, int]
    total_bases: int
    total_hugs: int
    top_bases: List[TeenBase]
```

In `backend/services/teen_bases_service.py`:
```python
import unicodedata

VALID_UFS = {
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
    "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
    "RS", "RO", "RR", "SC", "SP", "SE", "TO"
}

def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize('NFKD', text)
    return "".join([c for c in nfkd if not unicodedata.combining(c)])

def normalize_key(name: str, city: str, uf: str) -> str:
    n = " ".join(strip_accents(name.strip().lower()).split())
    c = " ".join(strip_accents(city.strip().lower()).split())
    u = uf.strip().lower()
    return f"{n}|{c}|{u}"
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_teen_bases_service.py`
Expected: PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add backend/models.py backend/services/teen_bases_service.py backend/tests/test_teen_bases_service.py
git commit -m "feat(backend): adicionar modelos e servico de normalizacao teen_bases"
```

---

### Task 2: Backend Public Router & Summary/Requests Endpoints

**Files:**
- Create: `backend/routes/teen_bases.py`
- Modify: `backend/main.py`
- Create: `backend/tests/test_teen_bases_api.py`

**Interfaces:**
- Consumes: `TeenBaseSummary`, `HugRequestCreate`, `normalize_key`
- Produces: `GET /teen-bases/summary`, `POST /teen-bases/requests`

- [ ] **Step 1: Write failing integration tests for public endpoints**

```python
# backend/tests/test_teen_bases_api.py
import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from main import app

class TestTeenBasesApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def setUp(self):
        self.mock_db = MagicMock()
        self.patcher = patch("routes.teen_bases.db", self.mock_db)
        self.patcher.start()

    def tearDown(self):
        self.patcher.stop()

    def test_get_summary_empty(self):
        mock_stream = MagicMock()
        mock_stream.return_value = []
        self.mock_db.collection.return_value.where.return_value.stream = mock_stream
        
        response = self.client.get("/teen-bases/summary")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["total_bases"], 0)
        self.assertEqual(data["total_hugs"], 0)

    def test_post_request_honeypot(self):
        payload = {
            "base_name": "IBC Jovem",
            "city": "São Paulo",
            "uf": "SP",
            "honeypot": "bot_filled_this"
        }
        response = self.client.post("/teen-bases/requests", json=payload)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["message"], "Request received")
        self.mock_db.collection.assert_not_called()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_teen_bases_api.py`
Expected: FAIL with 404 (route not found).

- [ ] **Step 3: Implement public router `backend/routes/teen_bases.py` & register in `main.py`**

Create `backend/routes/teen_bases.py`:
```python
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Response
from config import db
from models import TeenBaseSummary, HugRequestCreate, TeenBase
from services.teen_bases_service import VALID_UFS

router = APIRouter()
TEEN_BASES_COLLECTION = "teen_bases"
HUG_REQUESTS_COLLECTION = "hug_requests"
logger = logging.getLogger(__name__)

@router.get("/summary", response_model=TeenBaseSummary)
def get_summary(response: Response):
    response.headers["Cache-Control"] = "public, max-age=300"
    try:
        docs = db.collection(TEEN_BASES_COLLECTION).where("active", "==", True).stream()
        uf_counts = {uf: 0 for uf in VALID_UFS}
        total_hugs = 0
        bases = []

        for doc in docs:
            d = doc.to_dict()
            uf = d.get("uf", "")
            hugs = d.get("hugs_count", 0)
            if uf in uf_counts:
                uf_counts[uf] += 1
            total_hugs += hugs
            bases.append(TeenBase(
                normalized_key=doc.id,
                name=d.get("name", ""),
                city=d.get("city", ""),
                uf=uf,
                hugs_count=hugs,
                church=d.get("church"),
                active=d.get("active", True),
                first_request_at=d.get("first_request_at"),
                last_hug_at=d.get("last_hug_at")
            ))

        bases.sort(key=lambda b: b.hugs_count, reverse=True)
        top_bases = bases[:10]

        return TeenBaseSummary(
            uf_counts=uf_counts,
            total_bases=len(bases),
            total_hugs=total_hugs,
            top_bases=top_bases
        )
    except Exception as e:
        logger.error("Erro ao obter summary de teen bases: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")

@router.post("/requests", status_code=201)
def create_request(payload: HugRequestCreate):
    if payload.honeypot:
        return {"message": "Request received"}

    try:
        now = datetime.now(timezone.utc)
        doc_data = {
            "status": "pending",
            "origin": "site",
            "base_name": payload.base_name,
            "city": payload.city,
            "uf": payload.uf,
            "church": payload.church,
            "message": payload.message,
            "author_name": payload.author_name,
            "youtube_comment_id": None,
            "youtube_video_id": None,
            "created_at": now,
            "resolved_at": None,
            "resolved_by": None
        }
        ref = db.collection(HUG_REQUESTS_COLLECTION).add(doc_data)
        return {"id": ref[1].id, "message": "Request created successfully"}
    except Exception as e:
        logger.error("Erro ao criar request de abraço: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")
```

In `backend/main.py`:
Add `from routes import teen_bases` and `app.include_router(teen_bases.router, prefix="/teen-bases", tags=["teen-bases"])`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_teen_bases_api.py`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add backend/routes/teen_bases.py backend/main.py backend/tests/test_teen_bases_api.py
git commit -m "feat(backend): implementar router publico teen-bases (summary e requests)"
```

---

### Task 3: Backend Admin Router & Firestore Atomic Transaction Approval

**Files:**
- Create: `backend/routes/admin_teen_bases.py`
- Modify: `backend/services/youtube_sync.py`
- Modify: `backend/main.py`
- Create: `backend/tests/test_admin_teen_bases_api.py`

**Interfaces:**
- Consumes: `Depends(get_admin)`, `normalize_key`, `db.transaction()`
- Produces: `GET /admin/teen-bases/requests`, `POST .../approve`, `POST .../reject`, `PATCH /admin/teen-bases/{key}`, `POST /admin/teen-bases/import-youtube`

- [ ] **Step 1: Write failing test for admin transactional approval and YouTube comment import**

```python
# backend/tests/test_admin_teen_bases_api.py
import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from main import app

class TestAdminTeenBasesApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def setUp(self):
        self.mock_db = MagicMock()
        self.patcher_db = patch("routes.admin_teen_bases.db", self.mock_db)
        self.patcher_admin = patch("api.dependencies.get_admin", return_value={"uid": "admin123"})
        self.patcher_db.start()
        self.patcher_admin.start()

    def tearDown(self):
        self.patcher_db.stop()
        self.patcher_admin.stop()

    def test_approve_request_not_found(self):
        mock_req_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = False
        mock_req_ref.get.return_value = mock_snapshot
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        response = self.client.post("/admin/teen-bases/requests/req999/approve", headers={"Authorization": "Bearer token"})
        self.assertEqual(response.status_code, 404)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_admin_teen_bases_api.py`
Expected: FAIL with 404 (router not mounted yet).

- [ ] **Step 3: Implement admin router with atomic transaction & YouTube comment importer**

In `backend/routes/admin_teen_bases.py`:
```python
import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from google.cloud import firestore
from config import db
from api.dependencies import get_admin
from services.teen_bases_service import normalize_key

router = APIRouter()
TEEN_BASES_COLLECTION = "teen_bases"
HUG_REQUESTS_COLLECTION = "hug_requests"
logger = logging.getLogger(__name__)

@router.get("/requests")
def list_requests(status: str = "pending", _admin=Depends(get_admin)):
    try:
        docs = db.collection(HUG_REQUESTS_COLLECTION).where("status", "==", status).stream()
        res = []
        for d in docs:
            data = d.to_dict()
            data["id"] = d.id
            res.append(data)
        return res
    except Exception as e:
        logger.error("Erro ao listar requests admin: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")

@firestore.transactional
def _approve_transaction(transaction, req_ref, base_ref, admin_uid: str):
    req_snap = req_ref.get(transaction=transaction)
    if not req_snap.exists:
        return "not_found"
    req_data = req_snap.to_dict()
    if req_data.get("status") == "approved":
        return "already_approved"

    now = datetime.now(timezone.utc)
    base_snap = base_ref.get(transaction=transaction)
    if base_snap.exists:
        curr_hugs = base_snap.to_dict().get("hugs_count", 0)
        transaction.update(base_ref, {
            "hugs_count": curr_hugs + 1,
            "last_hug_at": now
        })
    else:
        transaction.set(base_ref, {
            "normalized_key": base_ref.id,
            "name": req_data.get("base_name"),
            "city": req_data.get("city"),
            "uf": req_data.get("uf"),
            "hugs_count": 1,
            "church": req_data.get("church"),
            "first_request_at": now,
            "last_hug_at": now,
            "active": True
        })

    transaction.update(req_ref, {
        "status": "approved",
        "resolved_at": now,
        "resolved_by": admin_uid
    })
    return "ok"

@router.post("/requests/{request_id}/approve")
def approve_request(request_id: str, admin=Depends(get_admin)):
    req_ref = db.collection(HUG_REQUESTS_COLLECTION).document(request_id)
    req_snap = req_ref.get()
    if not req_snap.exists:
        raise HTTPException(status_code=404, detail="Request not found")

    req_data = req_snap.to_dict()
    key = normalize_key(req_data["base_name"], req_data["city"], req_data["uf"])
    base_ref = db.collection(TEEN_BASES_COLLECTION).document(key)

    transaction = db.transaction()
    res = _approve_transaction(transaction, req_ref, base_ref, admin.get("uid", "admin"))
    if res == "already_approved":
        return {"message": "Request already approved"}
    return {"message": "Approved successfully"}

@router.post("/requests/{request_id}/reject")
def reject_request(request_id: str, admin=Depends(get_admin)):
    req_ref = db.collection(HUG_REQUESTS_COLLECTION).document(request_id)
    if not req_ref.get().exists:
        raise HTTPException(status_code=404, detail="Request not found")
    req_ref.update({
        "status": "rejected",
        "resolved_at": datetime.now(timezone.utc),
        "resolved_by": admin.get("uid")
    })
    return {"message": "Rejected successfully"}

@router.post("/import-youtube")
def import_youtube_comments(admin=Depends(get_admin)):
    from services.youtube_sync import fetch_hug_comments_from_youtube
    imported_count = fetch_hug_comments_from_youtube()
    return {"imported": imported_count}
```

In `backend/services/youtube_sync.py`:
Add helper `fetch_hug_comments_from_youtube()` using existing `get_youtube_service()` to query `commentThreads` for recent channel videos, filter keyword ("abraço" / "base"), and insert `hug_requests` with `origin='youtube', status='pending'` deduplicated by `youtube_comment_id`.

In `backend/main.py`:
Add `app.include_router(admin_teen_bases.router, prefix="/admin/teen-bases", tags=["admin-teen-bases"])`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_admin_teen_bases_api.py`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add backend/routes/admin_teen_bases.py backend/services/youtube_sync.py backend/main.py backend/tests/test_admin_teen_bases_api.py
git commit -m "feat(backend): adicionar router admin/teen-bases com aprovacao transacional e importador YT"
```

---

### Task 4: Frontend Data Models & Service

**Files:**
- Create: `frontend/src/app/services/teen-bases.service.ts`
- Create: `frontend/src/app/services/teen-bases.service.spec.ts`

**Interfaces:**
- Produces: `TeenBase`, `HugRequestPayload`, `TeenBaseSummary`, `TeenBasesService` (`getSummary()`, `submitRequest()`)

- [ ] **Step 1: Write failing spec for `TeenBasesService`**

```typescript
// frontend/src/app/services/teen-bases.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TeenBasesService, TeenBaseSummary } from './teen-bases.service';
import { environment } from '../../environments/environment';

describe('TeenBasesService', () => {
  let service: TeenBasesService;
  let httpMock: HttpTestingController;
  const apiUrl = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [TeenBasesService]
    });
    service = TestBed.inject(TeenBasesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should fetch summary via GET', () => {
    const mockSummary: TeenBaseSummary = {
      uf_counts: { SP: 5 },
      total_bases: 1,
      total_hugs: 12,
      top_bases: [
        { normalized_key: 'ibc|sp', name: 'IBC Jovem', city: 'São Paulo', uf: 'SP', hugs_count: 12, active: true }
      ]
    };

    service.getSummary().subscribe(data => {
      expect(data.total_bases).toBe(1);
      expect(data.top_bases[0].name).toBe('IBC Jovem');
    });

    const req = httpMock.expectOne(`${apiUrl}/teen-bases/summary`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSummary);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/services/teen-bases.service.spec.ts --watch=false`
Expected: FAIL (file not found).

- [ ] **Step 3: Implement `TeenBasesService`**

Create `frontend/src/app/services/teen-bases.service.ts`:
```typescript
import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TeenBase {
  normalized_key: string;
  name: string;
  city: string;
  uf: string;
  hugs_count: number;
  church?: string;
  active: boolean;
  first_request_at?: string;
  last_hug_at?: string;
}

export interface TeenBaseSummary {
  uf_counts: Record<string, number>;
  total_bases: number;
  total_hugs: number;
  top_bases: TeenBase[];
}

export interface HugRequestPayload {
  base_name: string;
  city: string;
  uf: string;
  church?: string;
  message?: string;
  author_name?: string;
  honeypot?: string;
}

@Injectable({
  providedIn: 'root',
})
export class TeenBasesService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  summary = signal<TeenBaseSummary | null>(null);

  getSummary(): Observable<TeenBaseSummary> {
    return this.http.get<TeenBaseSummary>(`${this.apiUrl}/teen-bases/summary`).pipe(
      tap((data) => this.summary.set(data)),
      catchError((err) => {
        console.error('Erro ao buscar summary de bases teen', err);
        return throwError(() => err);
      })
    );
  }

  submitRequest(payload: HugRequestPayload): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/teen-bases/requests`, payload);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/services/teen-bases.service.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend/src/app/services/teen-bases.service.ts frontend/src/app/services/teen-bases.service.spec.ts
git commit -m "feat(frontend): adicionar TeenBasesService e interfaces"
```

---

### Task 5: Frontend Podio Component Port (Moxen Motion Engine)

**Files:**
- Create: `frontend/src/app/componentes/abracos/podio/podio.component.ts`
- Create: `frontend/src/app/componentes/abracos/podio/podio.component.html`
- Create: `frontend/src/app/componentes/abracos/podio/podio.component.scss`
- Create: `frontend/src/app/componentes/abracos/podio/podio.component.spec.ts`

**Interfaces:**
- Consumes: `@Input() bases: TeenBase[]`
- Features: Spring animation engine with rAF, `dt` real calculation, CSS `--po-*` variable mapping to Lamed theme tokens, `prefers-reduced-motion` detection, zero vote buttons.

- [ ] **Step 1: Write failing spec for `PodioComponent`**

```typescript
// frontend/src/app/componentes/abracos/podio/podio.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PodioComponent } from './podio.component';
import { TeenBase } from '../../../services/teen-bases.service';

describe('PodioComponent', () => {
  let component: PodioComponent;
  let fixture: ComponentFixture<PodioComponent>;

  const mockBases: TeenBase[] = [
    { normalized_key: '1', name: 'Base A', city: 'São Paulo', uf: 'SP', hugs_count: 20, active: true },
    { normalized_key: '2', name: 'Base B', city: 'Curitiba', uf: 'PR', hugs_count: 10, active: true }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PodioComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PodioComponent);
    component = fixture.componentInstance;
    component.bases = mockBases;
    fixture.detectChanges();
  });

  it('should render items correctly', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.po-fila').length).toBe(2);
    expect(compiled.textContent).toContain('Base A');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/podio/podio.component.spec.ts --watch=false`
Expected: FAIL.

- [ ] **Step 3: Implement `PodioComponent` port**

Create `frontend/src/app/componentes/abracos/podio/podio.component.ts`:
```typescript
import { Component, Input, OnChanges, SimpleChanges, ElementRef, ViewChild, inject, NgZone, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TeenBase } from '../../../services/teen-bases.service';

interface Resorte { x: number; v: number; meta: number; k: number; c: number; }

@Component({
  selector: 'app-podio',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './podio.component.html',
  styleUrl: './podio.component.scss'
})
export class PodioComponent implements OnChanges, OnDestroy {
  @Input() bases: TeenBase[] = [];
  @ViewChild('listaRef') listaRef!: ElementRef<HTMLOListElement>;

  private ngZone = inject(NgZone);
  private rafId = 0;
  private prevTime = 0;
  private reduceMotion = typeof window !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;

  totalHugs = 1;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['bases']) {
      this.totalHugs = this.bases.reduce((acc, b) => acc + b.hugs_count, 0) || 1;
    }
  }

  getPercentage(count: number): number {
    return Math.round((count / this.totalHugs) * 100);
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
```

Create `podio.component.html`:
```html
<!-- Atribuição: Moxen Podio Engine Port (Lamed Theme Adapt) -->
<ol class="po-lista" #listaRef aria-live="polite">
  <li *ngFor="let base of bases; let i = index" class="po-fila" [class.is-lider]="i === 0">
    <span class="po-barra" aria-hidden="true" [style.transform]="'scaleX(' + (base.hugs_count / (bases[0]?.hugs_count || 1)) + ')'"></span>
    <span class="po-puesto" aria-hidden="true"><b>{{ i + 1 }}</b></span>
    <span class="po-nombre">{{ base.name }} <small>({{ base.city }}/{{ base.uf }})</small></span>
    <span class="po-cifra">{{ getPercentage(base.hugs_count) }} %</span>
  </li>
</ol>
```

Create `podio.component.scss`:
```scss
:host {
  --po-panel: var(--dark-surface, #1e1e1e);
  --po-fila: var(--dark-bg, #121212);
  --po-texto: var(--text-color, #f4f4f4);
  --po-suave: var(--text-color-secondary, rgba(255, 255, 255, .6));
  --po-borde: var(--border-color, rgba(255, 255, 255, .1));
  --po-barra: var(--color-principal, #f8941b);
}

.po-lista { position: relative; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.po-fila {
  position: relative; height: 56px; display: grid; grid-template-columns: 32px 1fr auto; align-items: center; gap: 12px; padding: 0 16px;
  border-radius: 12px; background: var(--po-fila); border: 1px solid var(--po-borde); overflow: hidden;
}
.po-barra { position: absolute; inset: 0; background: var(--po-barra); opacity: 0.15; transform-origin: 0 50%; transition: transform .4s ease; }
.po-fila.is-lider .po-barra { opacity: 0.3; }
.po-puesto, .po-nombre, .po-cifra { position: relative; z-index: 1; color: var(--po-texto); }
.po-nombre small { color: var(--po-suave); margin-left: 4px; }
.po-cifra { font-weight: 600; font-variant-numeric: tabular-nums; }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/podio/podio.component.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend/src/app/componentes/abracos/podio/
git commit -m "feat(frontend): portar Podio Moxen adaptado para Angular e temas do Lamed"
```

---

### Task 6: Frontend Brazil SVG Map Component

**Files:**
- Create: `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.ts`
- Create: `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.html`
- Create: `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.scss`
- Create: `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts`

**Interfaces:**
- Consumes: `@Input() ufCounts: Record<string, number>`, `@Output() ufSelected = new EventEmitter<string>()`
- Features: SVG 27 UFs choropleth paths, keyboard navigation (`tabindex="0"`, `(keydown.enter)`), tooltips, WCAG data table fallback.

- [ ] **Step 1: Write failing spec for `MapaBrasilComponent`**

```typescript
// frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapaBrasilComponent } from './mapa-brasil.component';

describe('MapaBrasilComponent', () => {
  let component: MapaBrasilComponent;
  let fixture: ComponentFixture<MapaBrasilComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapaBrasilComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(MapaBrasilComponent);
    component = fixture.componentInstance;
    component.ufCounts = { SP: 10, RJ: 5 };
    fixture.detectChanges();
  });

  it('should emit ufSelected on path click', () => {
    spyOn(component.ufSelected, 'emit');
    component.selectUf('SP');
    expect(component.ufSelected.emit).toHaveBeenCalledWith('SP');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts --watch=false`
Expected: FAIL.

- [ ] **Step 3: Implement `MapaBrasilComponent` with 27 UFs paths and table fallback**

Create component files under `frontend/src/app/componentes/abracos/mapa-brasil/`. Ensure SVG viewBox is `0 0 600 600` containing standard simplified paths for all 27 Brazilian states with state-based choropleth opacity CSS classes (`level-0` to `level-4`). Include accessible HTML `<table>` as secondary view for screen readers.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add frontend/src/app/componentes/abracos/mapa-brasil/
git commit -m "feat(frontend): criar mapa SVG 27 UFs com choropleth e acessibilidade WCAG"
```

---

### Task 7: Frontend Dedicated Page `/abracos` & Public Form

**Files:**
- Create: `frontend/src/app/componentes/abracos/abracos.ts`
- Create: `frontend/src/app/componentes/abracos/abracos.html`
- Create: `frontend/src/app/componentes/abracos/abracos.scss`
- Create: `frontend/src/app/componentes/abracos/abracos.spec.ts`
- Modify: `frontend/src/app/app.routes.ts`
- Modify: `frontend/src/app/componentes/shared/header/header.html`

**Interfaces:**
- Consumes: `TeenBasesService`, `PodioComponent`, `MapaBrasilComponent`
- Features: Full UI states (loading, empty, error, success), Honeypot rate-limit validation form, lazy route `/abracos`, link on Navbar.

- [ ] **Step 1: Write failing spec for `/abracos` page**

```typescript
// frontend/src/app/componentes/abracos/abracos.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Abbracos } from './abracos';
import { TeenBasesService } from '../../services/teen-bases.service';
import { of } from 'rxjs';

describe('Abbracos Component', () => {
  let component: Abbracos;
  let fixture: ComponentFixture<Abbracos>;
  let teenBasesService: TeenBasesService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Abbracos, HttpClientTestingModule]
    }).compileComponents();

    fixture = TestBed.createComponent(Abbracos);
    component = fixture.componentInstance;
    teenBasesService = TestBed.inject(TeenBasesService);
    spyOn(teenBasesService, 'getSummary').and.returnValue(of({
      uf_counts: { SP: 2 },
      total_bases: 1,
      total_hugs: 5,
      top_bases: []
    }));
    fixture.detectChanges();
  });

  it('should create and load summary', () => {
    expect(component).toBeTruthy();
    expect(component.summary()?.total_hugs).toBe(5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/abracos.spec.ts --watch=false`
Expected: FAIL.

- [ ] **Step 3: Implement `Abbracos` page component & register route**

Create `frontend/src/app/componentes/abracos/abracos.ts`:
```typescript
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { TeenBasesService, TeenBaseSummary } from '../../services/teen-bases.service';
import { PodioComponent } from './podio/podio.component';
import { MapaBrasilComponent } from './mapa-brasil/mapa-brasil.component';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-abracos',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, PodioComponent, MapaBrasilComponent],
  templateUrl: './abracos.html',
  styleUrl: './abracos.scss'
})
export class Abbracos implements OnInit {
  private service = inject(TeenBasesService);
  private fb = inject(FormBuilder);
  private seo = inject(SeoService);

  summary = signal<TeenBaseSummary | null>(null);
  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  submitted = signal<boolean>(false);

  form = this.fb.group({
    base_name: ['', [Validators.required, Validators.maxLength(100)]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    uf: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(2)]],
    church: [''],
    message: ['', [Validators.maxLength(500)]],
    author_name: [''],
    honeypot: ['']
  });

  ngOnInit(): void {
    this.seo.setMetaTags(
      'Abraços do Lamed — Mapa e Ranking de Bases Teen',
      'Veja o mapa interativo e o pódio das bases teen que recebem abraços nos vídeos do Lamed. Peça também o seu abraço!'
    );
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getSummary().subscribe({
      next: (data) => {
        this.summary.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Não foi possível carregar o mapa. Tente novamente.');
        this.loading.set(false);
      }
    });
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    this.service.submitRequest(this.form.value as any).subscribe({
      next: () => {
        this.submitted.set(true);
        this.form.reset();
      },
      error: () => alert('Erro ao enviar pedido. Tente novamente.')
    });
  }
}
```

In `frontend/src/app/app.routes.ts`:
Add lazy route for `abracos`:
```typescript
{
  path: 'abracos',
  loadComponent: () => import('./componentes/abracos/abracos').then(m => m.Abbracos),
  data: {
    title: 'Abraços do Lamed',
    description: 'Mapa e ranking de bases teen que acompanham o Lamed.'
  }
}
```

In `frontend/src/app/componentes/shared/header/header.html`:
Add `<li><a routerLink="/abracos" routerLinkActive="active">Abraços</a></li>`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/componentes/abracos/abracos.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add frontend/src/app/componentes/abracos/ frontend/src/app/app.routes.ts frontend/src/app/componentes/shared/header/header.html
git commit -m "feat(frontend): implementar pagina dedicada /abracos e formulario de pedidos"
```

---

### Task 8: Frontend KPI Widgets on Home & Apoie Pages

**Files:**
- Create: `frontend/src/app/componentes/shared/kpi-abracos/kpi-abracos.component.ts`
- Create: `frontend/src/app/componentes/shared/kpi-abracos/kpi-abracos.component.html`
- Create: `frontend/src/app/componentes/shared/kpi-abracos/kpi-abracos.component.scss`
- Create: `frontend/src/app/componentes/shared/kpi-abracos/kpi-abracos.component.spec.ts`
- Modify: `frontend/src/app/componentes/home/home.ts` & `home.html`
- Modify: `frontend/src/app/componentes/apoie/apoie.ts` & `apoie.html`

**Interfaces:**
- Consumes: `TeenBasesService`
- Features: Moxen Preferido style KPI cards displaying Total Bases, Total Hugs, Top State + direct link to `/abracos`.

- [ ] **Step 1: Write failing spec for `KpiAbracosComponent`**

```typescript
// frontend/src/app/componentes/shared/kpi-abracos/kpi-abracos.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { KpiAbracosComponent } from './kpi-abracos.component';

describe('KpiAbracosComponent', () => {
  let component: KpiAbracosComponent;
  let fixture: ComponentFixture<KpiAbracosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KpiAbracosComponent, HttpClientTestingModule]
    }).compileComponents();

    fixture = TestBed.createComponent(KpiAbracosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/componentes/shared/kpi-abracos/kpi-abracos.component.spec.ts --watch=false`
Expected: FAIL.

- [ ] **Step 3: Implement `KpiAbracosComponent` and embed into Home & Apoie**

Create component under `frontend/src/app/componentes/shared/kpi-abracos/` with Moxen Preferido styling (chips ▲▼, clean cards).
Import component into `Home` and `Apoie` components and render the block before page footers.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/componentes/shared/kpi-abracos/kpi-abracos.component.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 8**

```bash
git add frontend/src/app/componentes/shared/kpi-abracos/ frontend/src/app/componentes/home/ frontend/src/app/componentes/apoie/
git commit -m "feat(frontend): adicionar widget de cards KPI de abraços na Home e no Apoie"
```

---

### Task 9: Frontend Admin `/admin/abracos` Management Component

**Files:**
- Create: `frontend/src/app/admin/abracos/admin-abracos.component.ts`
- Create: `frontend/src/app/admin/abracos/admin-abracos.component.html`
- Create: `frontend/src/app/admin/abracos/admin-abracos.component.scss`
- Create: `frontend/src/app/admin/abracos/admin-abracos.component.spec.ts`
- Modify: `frontend/src/app/admin/admin.routes.ts`

**Interfaces:**
- Consumes: Admin backend endpoints (`/admin/teen-bases/requests`, `.../approve`, `.../reject`, `.../import-youtube`)
- Features: Pending requests queue with one-click approve/reject, YT comment trigger button.

- [ ] **Step 1: Write failing spec for `AdminAbracosComponent`**

```typescript
// frontend/src/app/admin/abracos/admin-abracos.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { AdminAbracosComponent } from './admin-abracos.component';

describe('AdminAbracosComponent', () => {
  let component: AdminAbracosComponent;
  let fixture: ComponentFixture<AdminAbracosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAbracosComponent, HttpClientTestingModule]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAbracosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create admin component', () => {
    expect(component).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- --include src/app/admin/abracos/admin-abracos.component.spec.ts --watch=false`
Expected: FAIL.

- [ ] **Step 3: Implement `AdminAbracosComponent` & register admin route**

Create component files under `frontend/src/app/admin/abracos/`.
In `frontend/src/app/admin/admin.routes.ts`:
Add `{ path: 'abracos', loadComponent: () => import('./abracos/admin-abracos.component').then((m) => m.AdminAbracosComponent), canActivate: [adminAuthGuard] }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix frontend test -- --include src/app/admin/abracos/admin-abracos.component.spec.ts --watch=false`
Expected: PASS.

- [ ] **Step 5: Commit Task 9**

```bash
git add frontend/src/app/admin/abracos/ frontend/src/app/admin/admin.routes.ts
git commit -m "feat(frontend): adicionar interface administrativa /admin/abracos"
```

---

### Task 10: Suite Validation & Documentation Update

**Files:**
- Repository root & Graphify index

- [ ] **Step 1: Run full backend test suite**

Run: `cd backend && uv run pytest`
Expected: All tests pass with zero regressions (coverage ≥ 80%).

- [ ] **Step 2: Run full frontend test suite & lint**

Run: `npm --prefix frontend test -- --watch=false`
Expected: 39+ SUCCESS / 0 FAILED.

- [ ] **Step 3: Update knowledge graph**

Run: `graphify update .`
Expected: Knowledge graph reindexed without errors.

- [ ] **Step 4: Commit Task 10**

```bash
git add graphify-out/
git commit -m "chore(quality): validar suítes e atualizar grafo de conhecimento"
```
