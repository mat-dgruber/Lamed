# 🧠 Acervo Normativo de Machine Learning Engineering (MLE) & MLOps

<div align="center">

[![Category](https://img.shields.io/badge/Pilar-Machine%20Learning%20%26%20MLOps-8B5CF6?style=for-the-badge)](../../README.md)
[![ADR](https://img.shields.io/badge/ADR-0011%20Institucionalizada-10B981?style=for-the-badge)](../../docs/adrs/0011-acervo-normativo-machine-learning-engineering-mlops.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-7C3AED?style=for-the-badge)](README.md)

<p align="center">
  <b>Diretriz canônica corporativa para engenharia de Machine Learning, transição segura de notebooks para produção, reprodutibilidade estrita (Tríade Código-Dados-Modelos), pipelines de treino contínuo (CT), observabilidade estatística de drift e governança de inferência de alta performance.</b>
</p>

</div>

---

## 🏛️ Visão Geral e Filosofia do Pilar

Em sistemas de software convencionais, a corretude do sistema é função determinística do código-fonte e da infraestrutura. Em **Machine Learning Engineering (MLE)**, o comportamento do sistema é determinado pela interseção dinâmica de três elementos mutáveis: **Código, Dados e Modelos**. Modelos em produção degradam em silêncio à medida que o mundo real muda (*data drift* e *concept drift*), mesmo quando o código da aplicação e a infraestrutura permanecem 100% estáveis e saudáveis.

Este pilar estabelece os padrões institucionais de engenharia de IA da organização, sintetizando o acervo pedagógico aprofundado da pós-graduação **FIAP Pós Tech em Machine Learning Engineering (Fases 1 a 4)** com o **estado da arte da indústria em 2025/2026** (Tríade Imutável de Artefatos, Contratos de Dados, LLMOps, inferência acelerada com vLLM/TensorRT-LLM e segurança defensiva OWASP ML/LLM):

```mermaid
graph LR
    subgraph F1 ["Fase 1: Produtização & Clean Code"]
        C1[Engenharia de Software para DS] --> C2[Tipagem Pydantic V2]
        C2 --> C3[Behavioral Testing de Modelos]
        C3 --> C4[APIs de Inferência FastAPI]
    end

    subgraph F2 ["Fase 2: Big Data & Reprodutibilidade"]
        D1[Lakehouse & Feature Store] --> D2[DVC: Versionamento de Dados]
        D2 --> D3[MLflow: Tracking & Registry]
        D3 --> D4[Docker & Kubernetes para ML]
    end

    subgraph F3 ["Fase 3: Cloud, CI/CD & Latência"]
        M1[GitHub Actions + CML] --> M2[Continuous Training Airflow]
        M2 --> M3[Otimização ONNX / TensorRT]
        M3 --> M4[Engines vLLM & LLMOps]
    end

    subgraph F4 ["Fase 4: Drift, Qualidade & Segurança"]
        S1[Detecção de Drift com Evidently] --> S2[Data Contracts & Pandera]
        S2 --> S3[Privacy by Design LGPD/GDPR]
        S3 --> S4[OWASP ML & LLM Security]
    end

    F1 --> F2 --> F3 --> F4
```

---

## 📊 Matriz de Maturidade MLOps (Níveis 0 a 3)

| Nível | Nomenclatura | Características Técnicas | Automação & Deploys | Monitoramento | Risco Corporativo |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **0** | **Artesanal (Notebook-Driven)** | Scripts soltos em Jupyter Notebooks, dependências não travadas, arquivos de pesos (`.pkl`) transferidos manualmente por rede ou pendrive. | Zero automação; deploys manuais e artesanais. | Nenhum ou apenas logs genéricos de servidor HTTP. | 🔴 **Crítico:** Incapacidade de reproduzir modelos, data leakage frequente e quebra silenciosa em produção. |
| **1** | **Pipelines Automatizados (CT)** | Separação modular de código, validação de dados na ingestão, pipelines de treino e validação orquestrados via DAGs (Airflow/Prefect). | Treinamento contínuo (CT) automatizado; deploy do modelo ainda semi-manual. | Rastreamento de métricas de treino e logs no MLflow. | 🟡 **Moderado:** Treino reproduzível, mas transição para produção ainda passível de falha humana. |
| **2** | **CI/CD/CT Completo** | A Tríade Imutável (Git SHA + DVC Hash + MLflow Run ID) versionada; pipelines de CI/CD via GitHub Actions + CML gerando relatórios de métricas em Pull Requests. | Deploy contínuo automatizado com gates de aprovação e canários em Kubernetes. | Monitoramento contínuo de latência, throughput e métricas de sistema no Prometheus/Grafana. | 🟢 **Baixo:** Sistema resiliente, auditável e com rollback imediato via Model Registry. |
| **3** | **Governança & LLMOps Avançado** | Contratos de Dados (Data Contracts) na ingestão, detecção estatística de drift (KS-test, PSI) com retreinamento disparado por eventos, guardrails de segurança OWASP e inferência acelerada (vLLM/TensorRT). | Deploys autônomos com testes A/B e Shadow Deployments; rollback a quente automatizado por degradação estatística. | Observabilidade em tempo real com OpenTelemetry, Evidently AI e alertas de drift em embeddings. | 🟢 **Soberano:** Máxima resiliência, conformidade legal estrita (LGPD/GDPR) e eficiência de custo/latência. |

---

## 🛠️ Stack Tecnológica Canônica Homologada

| Domínio de Engenharia | Ferramentas Homologadas | Justificativa & Trade-offs Corporativos |
| :--- | :--- | :--- |
| **Gerenciamento & Empacotamento** | `uv`, `pyproject.toml` | Resolução determinística ultra-rápida de dependências, isolamento hermético de ambientes virtuais e compilação de wheels corporativas. |
| **APIs de Inferência** | `FastAPI`, `Pydantic V2`, `Uvicorn` | Tipagem estrita na borda, documentação OpenAPI automática, validação em C/Rust de alta velocidade e suporte nativo a endpoints assíncronos. |
| **Controle de Versão de Dados** | `DVC (Data Version Control)` | Versionamento de grandes volumes de dados acoplado ao Git sem inflar o repositório, usando storage remoto em buckets (S3 / GCS / Azure). |
| **Rastreamento & Model Registry** | `MLflow` | Padrão da indústria para tracking de parâmetros, métricas e artefatos, com ciclo de vida auditado (`Staging` $\to$ `Production` $\to$ `Archived`). |
| **Containerização & Orquestração** | `Docker (Multi-stage)`, `Kubernetes`, `Helm` | Contêineres hardened com usuário não-root, isolamento de compilação, suporte a NVIDIA Container Toolkit (GPU) e auto-scaling HPA. |
| **Orquestração de Pipelines (CT)** | `Apache Airflow`, `Prefect` | Construção de Directed Acyclic Graphs (DAGs) robustos para ingestão, feature engineering e retreinamento contínuo. |
| **Engines de Alta Performance** | `ONNX Runtime`, `TensorRT`, `vLLM` | Compilação de grafos computacionais, quantização (INT8/FP8/AWQ) e inferência em lote dinâmico de alto throughput com PagedAttention. |
| **Monitoramento de Drift & Dados** | `Evidently AI`, `Great Expectations`, `Pandera` | Validação estrita de contratos de dados na ingestão e monitoramento estatístico de drift (Kolmogorov-Smirnov, PSI, distâncias vetoriais). |
| **Segurança & Serialização** | `Safetensors`, `OWASP ML Security` | Banimento estrito de `pickle` para carregamento de pesos externos; proteção contra Data Poisoning e ataques adversariais. |

---

## 📂 Guias Canônicos do Acervo

O acervo de Machine Learning Engineering é particionado nos seguintes documentos normativos:

1. [`guia-produtizacao-ml-clean-code-apis.md`](./guia-produtizacao-ml-clean-code-apis.md): **Fase 1** — Princípios de Clean Code em Python para Data Science, tipagem estrita com Pydantic V2, prevenção ativa de Data Leakage, Behavioral Testing de modelos (invariantes, direcionais e perturbação) e desenvolvimento de APIs de inferência assíncronas com FastAPI.
2. [`guia-big-data-mlops-dvc-mlflow-k8s.md`](./guia-big-data-mlops-dvc-mlflow-k8s.md): **Fase 2** — Arquitetura Big Data/Lakehouse, a Tríade Imutável de Artefatos, controle de versão de dados com DVC, Experiment Tracking e Model Registry com MLflow, e containerização multi-stage para CPU/GPU com Kubernetes.
3. [`guia-pipelines-ci-cd-treinamento-continuo-latencia.md`](./guia-pipelines-ci-cd-treinamento-continuo-latencia.md): **Fase 3** — Pipelines de CI/CD para ML com GitHub Actions e CML, Continuous Training (CT) com Airflow, otimização de latência com ONNX Runtime e TensorRT, quantização moderna e engines de inferência de alto throughput (vLLM).
4. [`guia-monitoramento-drift-qualidade-seguranca-ml.md`](./guia-monitoramento-drift-qualidade-seguranca-ml.md): **Fase 4** — Observabilidade contínua de modelos, detecção estatística de Data Drift e Concept Drift (KS-test, PSI), Data Contracts com Great Expectations/Pandera, conformidade com LGPD/GDPR (Privacy by Design) e blindagem contra o OWASP Top 10 for ML/LLMs.
