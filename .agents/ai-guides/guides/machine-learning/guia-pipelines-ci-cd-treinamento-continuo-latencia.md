# ⚡ Guia Canônico: CI/CD em MLOps, Continuous Training (CT) & Inferência de Alta Performance

<div align="center">

[![Fase](https://img.shields.io/badge/Fase-03%20Cloud%20MLOps%20%26%20Performance-8B5CF6?style=for-the-badge)](README.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-10B981?style=for-the-badge)](README.md)
[![Aceleração](https://img.shields.io/badge/Aceleração-ONNX%20%7C%20TensorRT%20%7C%20vLLM-E11D48?style=for-the-badge)](README.md)

<p align="center">
  <b>Manual normativo corporativo para automação de esteiras de CI/CD para ML (GitHub Actions + CML), retreinamento contínuo (Continuous Training - CT com Apache Airflow), compilação de grafos (ONNX / TensorRT), quantização moderna e engines de inferência de alto throughput para LLMs (vLLM).</b>
</p>

</div>

---

## 📚 Sumário Executivo

1. **A Esteira de CI/CD para ML: Diferenças Críticas do Software Tradicional**
2. **Automação com GitHub Actions & CML (Continuous Machine Learning)**
3. **Continuous Training (CT): Orquestração de Retreino com Apache Airflow**
4. **Estratégias Seguras de Rollout: Canary, Shadow Deploy e Testes A/B**
5. **Otimização de Inferência: Compilação ONNX Runtime e TensorRT**
6. **Quantização Moderna (INT8, FP8, AWQ) & Engines LLMOps (vLLM)**
7. **Checklist de Homologação de CI/CD e Baixa Latência**

---

## 1. A Esteira de CI/CD para ML: O Paradigma de Três Eixos

No desenvolvimento de software convencional, o CI valida sintaxe, testes unitários e compilação do binário. Em Machine Learning Engineering, o CI/CD deve responder a três eixos simultâneos:

1. **Validação de Código:** Linters, formatação, testes unitários de funções de engenharia de features.
2. **Validação de Dados:** Integridade de schemas, ausência de valores ausentes críticos e estabilidade de distribuição.
3. **Validação de Modelo:** O novo modelo candidato deve superar os baselines históricos em métricas de negócio (F1, AUC-ROC, RMSE) e não introduzir viés nem regressão de latência.

```mermaid
graph TD
    PR[Pull Request Aberto no GitHub] --> CI_Code[1. Lint & Testes Unitários de Código]
    CI_Code --> CI_Data[2. Validação de Schemas e Contratos de Dados]
    CI_Data --> CI_Model[3. Treino / Avaliação com CML no Runner]
    CI_Model --> Report[4. Relatório Markdown + Gráficos Comentados no PR]
    Report --> Gate{Superou Modelo Atual?}
    Gate -->|Sim| Approve[Aprovado para Staging]
    Gate -->|Não| Block[Bloqueado pelo CI Gate]
```

---

## 2. Automação com GitHub Actions & CML (Continuous Machine Learning)

O **CML (Continuous Machine Learning)** conecta a execução de tarefas pesadas de ML ao fluxo de Pull Requests do GitHub Actions, gerando tabelas comparativas e gráficos estatísticos nos comentários do PR.

### 2.1. Workflow Canônico de CI/CD com CML
```yaml
# .github/workflows/ml-ci.yml
name: Machine Learning CI & Evaluation

on:
  pull_request:
    paths:
      - 'src/meu_modelo/**'
      - 'data/**.dvc'
      - 'params.yaml'

# Menor privilégio: comentar no PR e federar OIDC com a AWS (sem chaves estáticas).
# Actions fixadas por SHA de commit (40 hex), tag no comentário; SHAs obtidos via
# `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` em 2026-12-06.
permissions:
  contents: read
  pull-requests: write
  id-token: write

jobs:
  evaluate-model:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - name: Checkout Código
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0

      - name: Configurar Python & uv
        uses: astral-sh/setup-uv@36300bab3f61b84e19f32b6bd26b7897f3c7e951 # v10.4.2
        with:
          python-version: "3.11"
          activate-environment: true

      # CML é distribuído via npm/setup-cml, não via PyPI.
      # Fonte: https://github.com/iterative/cml#readme (acesso em 2026-12-06)
      - name: Configurar CML
        uses: iterative/setup-cml@e5f9f4673e0a8f275c45cc66dbbfd29c8469fb4e # v2.1.0

      - name: Instalar Dependências
        run: uv pip install -r pyproject.toml "dvc[s3]"

      # Credenciais AWS temporárias via OIDC (role com trust policy restrita ao repositório).
      # Fonte: https://github.com/aws-actions/configure-aws-credentials#readme (acesso em 2026-12-06)
      - name: Autenticar na AWS via OIDC
        uses: aws-actions/configure-aws-credentials@dc15517bef6b1d2dbba9c6871a971c61ecfbc08e # v6.3.2
        with:
          role-to-assume: ${{ vars.AWS_DVC_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}

      - name: Baixar Dados via DVC
        run: |
          dvc pull data/processed/val_features.parquet.dvc

      - name: Treinar e Avaliar Modelo Candidato
        run: |
          python src/meu_modelo/models/train.py --eval-only
          python src/meu_modelo/models/generate_reports.py

      - name: Publicar Relatório CML no Pull Request
        env:
          REPO_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          echo "## 📊 Avaliação do Modelo Candidato (CML Report)" >> report.md
          echo "" >> report.md
          cat reports/metrics_summary.md >> report.md
          echo "" >> report.md
          echo "### Curva ROC e Matriz de Confusão" >> report.md
          echo "![](./reports/roc_curve.png)" >> report.md
          echo "![](./reports/confusion_matrix.png)" >> report.md
          cml comment create report.md
```

---

## 3. Continuous Training (CT): Orquestração com Apache Airflow

Modelos em produção sofrem degradação contínua. O **Continuous Training (CT)** automatiza a reciclagem do modelo sem intervenção humana manual.

### 3.1. Gatilhos de Retreinamento (Triggers):
1. **Agendado (Time-Driven):** Execução periódica (semanal ou mensal) para incorporar dados recentes de sazonalidade.
2. **Orientado a Volume (Data-Driven):** Disparado quando a camada Gold acumula um volume estipulado de novos dados rotulados (ex.: $+50.000$ novos registros).
3. **Orientado a Degradação (Drift-Driven):** Disparado automaticamente quando alertas de *Data Drift* ou *Concept Drift* disparam no monitoramento.

### 3.2. Padrão de DAG do Apache Airflow para Retreinamento
```python
# dags/retrain_credit_model_dag.py
from datetime import datetime, timedelta
# Airflow 3: autoria via Task SDK (`airflow.sdk`) e `schedule` (o `schedule_interval` foi removido).
# Fonte: https://airflow.apache.org/docs/apache-airflow/stable/release_notes.html (acesso em 2026-12-06)
# Pods isolados no cluster em vez de DockerOperator com docker.sock (que dá root no host).
from airflow.sdk import DAG
from airflow.providers.cncf.kubernetes.operators.pod import KubernetesPodOperator

default_args = {
    "owner": "mle-team",
    "depends_on_past": False,
    "email_on_failure": True,
    "email": ["ml-alerts@empresa.com"],
    "retries": 2,
    "retry_delay": timedelta(minutes=5),
}

with DAG(
    dag_id="continuous_training_credit_model",
    default_args=default_args,
    schedule="@weekly",
    start_date=datetime(2026, 1, 1),
    catchup=False,
    tags=["mle", "credit", "retrain"],
) as dag:

    validate_new_data = KubernetesPodOperator(
        task_id="validate_new_data_contracts",
        namespace="ml-training",
        image="registry.empresa.com/ml/data-validator:1.3.0@sha256:<digest>",
        cmds=["python", "validate_contracts.py"],
        arguments=["--dataset", "gold/credit_new.parquet"],
        on_finish_action="delete_pod",
    )

    execute_retrain = KubernetesPodOperator(
        task_id="retrain_and_evaluate_model",
        namespace="ml-training",
        image="registry.empresa.com/ml/credit-trainer:2.0.1@sha256:<digest>",
        cmds=["python", "train_and_register.py"],
        arguments=["--min-auc-threshold", "0.85"],
        on_finish_action="delete_pod",
    )

    validate_new_data >> execute_retrain
```

---

## 4. Estratégias Seguras de Rollout: Canary, Shadow & A/B

Modelos de ML nunca são promovidos de uma só vez para 100% dos usuários.

```mermaid
graph TD
    Client[Requisições de Clientes] --> Router{Load Balancer / Ingress}

    subgraph Shadow ["Shadow Deployment (Dark Traffic)"]
        Router -->|100% Tráfego Oficial| ModV1["Modelo V1 (Produção Atual)"]
        Router -.->|Cópia 100% Assíncrona| ModV2["Modelo V2 (Candidato Sombra)"]
        ModV1 --> Resp[Resposta ao Usuário]
        ModV2 -.-> AuditLogs[(Logs de Comparação & Latência)]
    end
```

### Modos de Lançamento:
1. **Shadow Deployment (Dark Traffic):** O tráfego de produção é duplicado de forma assíncrona para o novo modelo candidato. Apenas a resposta do modelo antigo é enviada ao cliente, permitindo aferir a latência real e estabilidade do novo modelo sem risco algum ao usuário.
2. **Canary Deployment (10% $\to$ 50% $\to$ 100%, mesmo protocolo de `guides/devops/guia-devops-ci-cd-pipelines-seguras.md` §5):** O tráfego real é gradualmente roteado para o novo modelo enquanto métricas de erro HTTP e distribuições de predição são observadas.
3. **Testes A/B de Modelos:** Roteamento de usuários fixos por hash (ex.: `hash(user_id) % 2`) para medir impacto direto em KPIs de negócio (taxa de conversão, índice de inadimplência).

---

## 5. Otimização de Inferência: Compilação ONNX Runtime e TensorRT

Servir modelos brutos de PyTorch ou Scikit-Learn consome memória excessiva e impõe overhead de interpretação Python.

### 5.1. Exportação para ONNX (Open Neural Network Exchange)
O ONNX desacopla o treinamento do runtime de inferência, permitindo rodar em C++ com kernels matemáticos altamente vetorizados:

```python
# src/meu_modelo/models/export_onnx.py
import torch
import onnx
import onnxruntime as ort
import numpy as np

def export_pytorch_to_onnx(model, dummy_input, onnx_path: str):
    """Exporta grafo de PyTorch para formato ONNX padronizado."""
    model.eval()
    torch.onnx.export(
        model,
        dummy_input,
        onnx_path,
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input_features"],
        output_names=["predictions"],
        dynamic_axes={"input_features": {0: "batch_size"}, "predictions": {0: "batch_size"}}
    )
    # Validação do grafo exportado
    onnx_model = onnx.load(onnx_path)
    onnx.checker.check_model(onnx_model)
    print(f"Modelo ONNX validado com sucesso em {onnx_path}")

def run_onnx_inference(onnx_path: str, input_data: np.ndarray) -> np.ndarray:
    """Execução de alta performance com ONNX Runtime."""
    session = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
    inputs = {session.get_inputs()[0].name: input_data}
    return session.run(None, inputs)[0]
```

---

## 6. Quantização Moderna & Engines de Alto Throughput (vLLM)

### 6.1. Quantização: Redução de Precisão Matemática
Reduzir a precisão dos pesos de FP32 para FP16, INT8 ou FP8 reduz o uso de VRAM em até 75% e multiplica a velocidade de processamento com perda estatística desprezível:
- **INT8 / FP8:** Padrão para redes neurais densas e transformers em hardware moderno (NVIDIA Hopper/Ada Lovelace).
- **AWQ / GPTQ:** Algoritmos modernos de quantização pós-treinamento para LLMs, preservando canais de pesos salientes.

### 6.2. vLLM: O Padrão Ouro para Inferência de LLMs
Para servir modelos de linguagem e modelos de fundação, **é proibido usar Hugging Face Transformers puro em produção**. A engine canônica é o **vLLM**:
- **PagedAttention:** Gerencia a memória KV-Cache como páginas de memória virtual do SO, eliminando 96% do desperdício de VRAM.
- **Continuous Batching:** Requisições que chegam dinamicamente são agrupadas imediatamente nas iterações de geração, multiplicando o throughput por 5 a 10 vezes.

```bash
# Execução canônica de servidor vLLM em contêiner com suporte a GPU.
# Imagem fixada por tag + digest; checkpoint já quantizado em AWQ (o vLLM detecta a
# quantização pelo config do modelo); VLLM_API_KEY exige Bearer token em /v1/*.
# Fontes (acesso em 2026-12-06): https://hub.docker.com/r/vllm/vllm-openai/tags ·
# https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-AWQ ·
# https://github.com/vllm-project/vllm/blob/v0.34.0/vllm/envs.py
# Chave injetada em RAM, nunca literal: VLLM_API_KEY="op://<cofre>/vllm/api-key" op run -- ./serve.sh
docker run --gpus all \
  -p 8000:8000 \
  --ipc=host \
  -e VLLM_API_KEY \
  vllm/vllm-openai:v0.34.0@sha256:20fdb089454afbb324efa4110a2c025ff7b27cc1a086e07aa580b18df8ad1ce1 \
  --model Qwen/Qwen2.5-7B-Instruct-AWQ \
  --max-model-len 8192 \
  --tensor-parallel-size 1
```

---

## 7. Checklist de Homologação de CI/CD e Baixa Latência

- [ ] **Workflow de CI Ativo:** GitHub Actions executa validação de lint, schemas e modelo em todo PR que toca ML.
- [ ] **Relatórios CML em PR:** Métricas e gráficos visuais são postados automaticamente no PR antes da aprovação do merge.
- [ ] **DAG de Retreinamento:** Pipeline de CT configurado no Airflow com validação de threshold mínimo de qualidade.
- [ ] **Rollout Seguro Definido:** Novos deploys utilizam estratégia Shadow ou Canary progressivo com rollback a quente.
- [ ] **Inferência Otimizada:** Modelos tabulares/profundos foram exportados para ONNX Runtime ou TensorRT.
- [ ] **Engine de Alto Throughput:** Aplicações de GenAI/LLM utilizam vLLM ou TensorRT-LLM com quantização homologada.
