<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor           | Descrição
--------------------------------------------------------------------------------
2026-12-13 | backend-engineer | Criação da ADR 0006 definindo os adaptadores reais do /admin.
2026-12-16 | setup-update | Adequação ao padrão canônico: log de manutenção e seção "2. Decisão de Arquitetura".
================================================================================
-->

# ADR 0006: Adaptadores reais (Storage, Auth, Audit, Drive, YouTube) no `/admin`

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Proposta** (2026-12-13), aguardando aceite |
| **Tags** | `admin`, `firebase`, `drive`, `youtube`, `audit` |
| **ADRs Relacionadas** | Estende ADR-0003 e ADR-0004 |

## Contexto

O router `/admin` injetava implementações **in-memory** de Storage, RoleManager, AuditLog, Drive, YouTube e Analytics também em produção; só o Firestore era real. Uploads, papéis, importação do Drive, sync do YouTube e trilha de auditoria não persistiam nem alcançavam os serviços reais.

## 2. Decisão de Arquitetura

- Em runtime real (`should_use_firestore()`), `app/modules/admin/integrations.py` fornece: `FirebaseStorageClient`, `FirebaseRoleManager`, `FirestoreAuditLogRepository` (`audit_logs`), `GoogleDriveClient` (REST + ADC, `drive.readonly`), `YouTubeApiSyncClient` (Data API v3, chave de API) e `UnavailableAnalyticsProvider` (GA4 ainda não integrado: painel em modo degradado, sem números fictícios).
- Em dev/pytest, continuam as implementações in-memory.
- Upload de capa via corpo binário bruto (`POST /admin/storage/upload?folder&filename`), sem multipart, evitando nova dependência.
- Sync do YouTube preserva `lesson_key`/`is_active` editados à mão e vincula bundles sem vídeo pela `lesson_key`.
- Órfãos do Storage: carência de 24 h para uploads recentes e referências detectadas também no corpo de artigos/bundles.

## Consequências

- Operação: compartilhar a pasta do Drive com a service account do Cloud Run; a service account precisa de Storage Object Admin, Firebase Auth Admin e Datastore User; injetar `YOUTUBE_API_KEY` via `op run`.
- `audit_logs` lê as últimas 1000 entradas e filtra em memória (índice composto se crescer).
- Adaptadores validados apenas com transportes/fakes; falta validação ao vivo.
