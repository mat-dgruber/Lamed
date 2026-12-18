# 🗄️ Guia Canônico: Big Data Architecture, Reprodutibilidade (DVC & MLflow) e Kubernetes

<div align="center">

[![Fase](https://img.shields.io/badge/Fase-02%20Big%20Data%20%26%20MLOps-8B5CF6?style=for-the-badge)](README.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-10B981?style=for-the-badge)](README.md)
[![Tooling](https://img.shields.io/badge/Tooling-DVC%20%7C%20MLflow%20%7C%20Kubernetes-0284C7?style=for-the-badge)](README.md)

<p align="center">
  <b>Manual normativo corporativo para governança de dados em grande escala, garantia matemática de reprodutibilidade via Tríade Imutável (Git + DVC + MLflow), rastreamento de experimentos, Model Registry auditado e orquestração de contêineres de inferência em Kubernetes com aceleração GPU.</b>
</p>

</div>

---

## 📚 Sumário Executivo

1. **A Arquitetura de Big Data & O Modelo Lakehouse para ML**
2. **A Tríade Imutável de Artefatos: Código, Dados e Modelos**
3. **Data Version Control (DVC): Governança de Datasets em Escala**
4. **MLflow: Experiment Tracking & Model Registry Auditado**
5. **Containerização Multi-Stage para ML & Suporte a Hardware GPU**
6. **Deploy e Escala em Kubernetes: HPA e Prevenção de OOMKill**
7. **Checklist de Homologação da Camada de Reprodutibilidade**

---

## 1. A Arquitetura de Big Data & O Modelo Lakehouse para ML

O sucesso de modelos de Machine Learning depende da qualidade e integridade do pipeline de dados. Em conformidade com a arquitetura moderna de **Lakehouse (Arquitetura Medalhão)**, os dados que alimentam os modelos devem ser estritamente segregados em três camadas:

```mermaid
graph TD
    Raw[Fontes Transacionais / APIs / Logs] --> Bronze[Camada Bronze: Raw Data Imutável]
    Bronze --> Silver[Camada Silver: Dados Limpos, Tipados & Dedup]
    Silver --> Gold[Camada Gold: Feature Store & Tabelas Analíticas]
    Gold --> Training[Pipeline de Treinamento DVC]
    Training --> ModelRegistry[MLflow Model Registry]
```

### As Camadas do Lakehouse para Machine Learning:
1. **Camada Bronze (Raw):** Dados brutos ingeridos em formato imutável (`json`, `csv`, logs), preservando histórico e metadados originais de ingestão.
2. **Camada Silver (Conformed):** Dados limpos, deduplicados, convertidos para formato colunar de alta performance (**Apache Parquet** em tabelas **Apache Iceberg**, padrão corporativo do `guides/database/guia-engenharia-banco-dados-schemas-resilientes.md` §9.1; Delta Lake só onde a plataforma já for Delta-nativa) com schemas explícitos.
3. **Camada Gold (Feature Store):** Features agregadas, normalizadas e prontas para consumo de modelos (ex.: médias móveis de transações por cliente, contadores de eventos), evitando que cada cientista de dados recalcule features do zero.

---

## 2. A Tríade Imutável de Artefatos

No desenvolvimento de software tradicional, o commit do Git (`Git SHA`) garante a reprodutibilidade exata do binário. Em Machine Learning, o código sozinho é incapaz de recriar o modelo: **treinar o mesmo código sobre dados diferentes gera um modelo diferente**.

### A Fórmula da Reprodutibilidade Soberana:
$$\text{Reproduzibilidade Total} = \text{Código (Git SHA)} + \text{Dados (DVC Hash)} + \text{Modelo (MLflow Run ID)}$$

Nenhum modelo é promovido para homologação ou produção sem que esses três identificadores estejam estritamente vinculados:

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Engenheiro / CI
    participant Git as Repositório Git (Código)
    participant DVC as Storage Remoto S3/GCS (Dados)
    participant MLflow as MLflow Tracking (Experimentos)

    Dev->>Git: Commit de código e arquivo ponte dvc.yaml / dataset.dvc
    Dev->>DVC: dvc push (envia dataset volumoso para bucket S3/GCS)
    Dev->>MLflow: Registra Run ID com hiperparâmetros, métricas e Git SHA
    MLflow-->>Dev: Retorna Model URI imutável vinculado ao Git SHA e DVC Hash
```

---

## 3. Data Version Control (DVC): Governança de Datasets em Escala

O Git não foi projetado para armazenar arquivos binários de múltiplos gigabytes. O **DVC (Data Version Control)** resolve esse gargalo versionando metadados leves no Git enquanto armazena os dados brutos em buckets remotos (AWS S3, Google Cloud Storage, Azure Blob ou MinIO).

### 3.1. Configuração do Storage Remoto
```bash
# Inicializar o DVC no repositório
dvc init

# Configurar o armazenamento remoto corporativo (ex: S3)
dvc remote add -d meu-storage s3://bucket-corporativo-ml/datasets/
dvc config core.autostage true

# Versionar um dataset de 10GB
dvc add data/raw/train_features.parquet
git add data/raw/train_features.parquet.dvc .gitignore
git commit -m "data: adicionar dataset v2 de treino de crédito"

# Sincronizar os dados pesados com o storage remoto
dvc push
```

### 3.2. Pipelines Declarativos com `dvc.yaml`
Pipelines de ML devem ser declarados com rastreamento estrito de dependências e saídas. O DVC recalcula um estágio apenas se as dependências (código ou dados) tiverem sido alteradas:

```yaml
# dvc.yaml
stages:
  preprocess:
    cmd: python src/meu_modelo/data/preprocessor.py
    deps:
      - data/raw/train_features.parquet
      - src/meu_modelo/data/preprocessor.py
    outs:
      - data/processed/X_train.parquet
      - data/processed/y_train.parquet

  train:
    cmd: python src/meu_modelo/models/train.py
    deps:
      - data/processed/X_train.parquet
      - data/processed/y_train.parquet
      - src/meu_modelo/models/train.py
    params:
      - train.learning_rate
      - train.max_depth
    outs:
      - models/model.skops
    metrics:
      - reports/metrics.json:
          cache: false
```

---

## 4. MLflow: Experiment Tracking & Model Registry Auditado

O **MLflow** centraliza o ciclo de vida do modelo: rastreamento de hipóteses no laboratório e governança rigorosa de release.

### 4.1. Instrumentação de Treino com MLflow Tracking
```python
# src/meu_modelo/models/train.py
import mlflow
import mlflow.sklearn
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import f1_score, roc_auc_score

def execute_training(params: dict, X_train, y_train, X_val, y_val):
    mlflow.set_experiment("concessao-credito-v2")

    with mlflow.start_run() as run:
        # 1. Log de parâmetros
        mlflow.log_params(params)

        # 2. Treinamento
        clf = GradientBoostingClassifier(**params)
        clf.fit(X_train, y_train)

        # 3. Métricas de validação
        y_pred = clf.predict(X_val)
        y_prob = clf.predict_proba(X_val)[:, 1]

        f1 = float(f1_score(y_val, y_pred))
        auc = float(roc_auc_score(y_val, y_prob))

        mlflow.log_metric("f1_score", f1)
        mlflow.log_metric("roc_auc", auc)

        # 4. Assinatura do Modelo (Model Signature)
        from mlflow.models.signature import infer_signature
        signature = infer_signature(X_train, y_pred)

        # 5. Registro do Artefato
        mlflow.sklearn.log_model(
            sk_model=clf,
            name="model",  # artifact_path está depreciado
            signature=signature,
            registered_model_name="modelo-concessao-credito",
            serialization_format=mlflow.sklearn.SERIALIZATION_FORMAT_SKOPS,  # sem pickle
        )
        # Fonte: https://mlflow.org/docs/latest/api_reference/python_api/mlflow.sklearn.html (acesso em 2026-12-07)

        print(f"Treino concluído. Run ID: {run.info.run_id} | F1: {f1:.4f} | AUC: {auc:.4f}")
```

### 4.2. Governança no Model Registry: Aliases e Tags
Model Stages (`Staging`/`Production`/`Archived`) estão depreciados desde o MLflow 2.9.0 (https://mlflow.org/docs/latest/ml/model-registry/workflow/, acesso em 2026-12-07). Use aliases e tags:
1. Candidato recém-treinado: versão nova, sem alias.
2. Em homologação (carga, integração e drift): alias `@challenger` e tag `validation_status=pending`.
3. Ativo em produção: alias `@champion` via `MlflowClient().set_registered_model_alias(name, "champion", version)` e tag `validation_status=approved`.
4. Versão anterior: perde o alias e mantém tags para histórico e auditoria.

> **Regra:** A promoção para `@champion` requer aprovação documentada e validação de que as métricas superam o modelo em produção atual em pelo menos 1% sem regressão de latência.

---

## 5. Containerização Multi-Stage para ML & Suporte a Hardware GPU

Contêineres de Machine Learning frequentemente sofrem de *Image Bloat* (imagens de 15GB contendo compiladores, compiladores C++, caches de pip e drivers desnecessários).

### 5.1. Padrão Canônico de Dockerfile Multi-Stage (CPU / GPU)
```dockerfile
# Estágio 1: Build & Dependências com compiladores
FROM python:3.11-slim AS builder

WORKDIR /build

# uv fixado por versão; instala respeitando o uv.lock e sem modo editável, para que o
# venv copiado ao runtime não dependa de /build/src.
# Fonte: https://docs.astral.sh/uv/guides/integration/docker/ (acesso em 2026-12-06)
COPY --from=ghcr.io/astral-sh/uv:0.13.13 /uv /uvx /bin/
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_PYTHON_DOWNLOADS=0 \
    UV_LINK_MODE=copy

COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project --no-editable

COPY src/ ./src/
RUN uv sync --locked --no-dev --no-editable

# Estágio 2: Runtime Final Hardened & Leve
FROM python:3.11-slim AS runtime

# Criação de usuário não-root (Zero-Trust)
RUN groupadd -r mle && useradd -r -g mle -u 10001 -s /sbin/nologin mle

WORKDIR /app

# Copia apenas o virtualenv (projeto instalado como pacote, sem código-fonte solto)
COPY --from=builder /opt/venv /opt/venv

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

USER mle

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/healthz')" || exit 1

ENTRYPOINT ["uvicorn", "meu_modelo.api.app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
```

---

## 6. Deploy e Escala em Kubernetes: HPA e Prevenção de OOMKill

Modelos em produção enfrentam picos de requisições e consumo elevado de memória durante a montagem de matrizes de inferência.

### 6.1. Manifesto Kubernetes Production-Ready
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ml-inference-credit
  namespace: ml-production
  labels:
    app: ml-credit
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ml-credit
  template:
    metadata:
      labels:
        app: ml-credit
    spec:
      # Campos exigidos pelo perfil PSS `restricted` (namespace rejeita o Pod sem eles).
      # Fonte: https://kubernetes.io/docs/concepts/security/pod-security-standards/ (acesso em 2026-12-06)
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
        fsGroup: 10001
        seccompProfile:
          type: RuntimeDefault
      containers:
      - name: inference-service
        image: registry.empresa.com/ml/credit-model:v1.4.0@sha256:<digest>
        imagePullPolicy: IfNotPresent
        securityContext:
          allowPrivilegeEscalation: false
          capabilities:
            drop:
              - ALL
        resources:
          requests:
            memory: "2Gi"
            cpu: "1000m"
          limits:
            memory: "4Gi" # Limite estrito contra Out-Of-Memory (OOMKill)
            cpu: "2000m"
        ports:
        - containerPort: 8000
        # Carga de modelo é lenta: liveness/readiness só começam após o startup passar (até 5 min).
        startupProbe:
          httpGet:
            path: /readyz
            port: 8000
          periodSeconds: 5
          failureThreshold: 60
        livenessProbe:
          httpGet:
            path: /healthz
            port: 8000
          initialDelaySeconds: 15
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /readyz
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 5
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ml-credit-hpa
  namespace: ml-production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ml-inference-credit
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

> CPU é proxy fraco para inferência (GPU, batching, I/O de modelo). Quando houver fila ou SLO de latência, escale pelo sinal real com **KEDA** (padrão em `guides/devops/guia-infraestrutura-iac-containers-kubernetes.md` §3), ex.: trigger `prometheus` sobre p95 de latência ou requisições em voo por réplica (https://keda.sh/docs/latest/scalers/prometheus/, acesso em 2026-12-07).

---

## 7. Checklist de Homologação da Camada de Reprodutibilidade

- [ ] **Tríade Imutável Registrada:** Toda versão de modelo possui Git SHA, DVC Hash e MLflow Run ID mapeados.
- [ ] **Storage Remoto Configurado:** Datasets pesados estão sincronizados em bucket S3/GCS (`dvc push` executado).
- [ ] **Model Registry Homologado:** Modelo assinado no MLflow com tags de versão e métricas de baseline superadas.
- [ ] **Multi-Stage Build:** Dockerfile sem compiladores ou lixo de build no runtime; executando como usuário não-root.
- [ ] **Resource Limits no K8s:** `requests` e `limits` explícitos de CPU e memória configurados em todos os manifests.
- [ ] **Probes Ativos:** Probes `/healthz` e `/readyz` integrados e operacionais no Kubernetes.
