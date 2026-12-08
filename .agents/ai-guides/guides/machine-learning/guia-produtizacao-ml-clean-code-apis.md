# 🧪 Guia Canônico: Produtização de Modelos de ML, Clean Code & APIs de Inferência

<div align="center">

[![Fase](https://img.shields.io/badge/Fase-01%20Produtização%20de%20Modelos-8B5CF6?style=for-the-badge)](README.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-10B981?style=for-the-badge)](README.md)
[![Padrão](https://img.shields.io/badge/Framework-FastAPI%20%7C%20Pydantic%20V2-3B82F6?style=for-the-badge)](README.md)

<p align="center">
  <b>Manual canônico para transição de modelos do Jupyter Notebook para código de produção: Clean Code em Python, tipagem estrita com Pydantic V2, prevenção ativa de Data Leakage, Behavioral Testing (invariantes e direcionais) e APIs assíncronas de inferência de baixa latência.</b>
</p>

</div>

---

```yaml heuristics
guide: machine-learning
version: 3
requires: [padrao-criacao-adrs]
heuristics:
  - id: MLE-01
    title: Checklist de Machine Learning Engineering em .agents/rules/machine-learning.md
    when: 'sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" python && ! test -f .agents/rules/machine-learning.md'
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/machine-learning.md" > .agents/rules/machine-learning.md
    update: |
      if test -f .agents/rules/machine-learning.md && grep -q '<!-- Fonte canônica:' .agents/rules/machine-learning.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/machine-learning.md || ! grep -q '^paths:' .agents/rules/machine-learning.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/machine-learning.md" > .agents/rules/machine-learning.md
      fi
      if test -f .claude/rules/machine-learning.md && grep -q '<!-- Fonte canônica:' .claude/rules/machine-learning.md && ! grep -q '^paths:' .claude/rules/machine-learning.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/machine-learning.md" .claude/rules/machine-learning.md
      fi
    verify: "grep -q 'Checklist Canônico de Machine Learning Engineering' .agents/rules/machine-learning.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/machine-learning.md"

  - id: MLE-02
    title: Proibição estrita de serialização insegura pickle em favor de Safetensors, ONNX ou skops
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" python && git grep -q --untracked -E "pickle\.loads?\(" -- '*.py' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/__tests__/**' ':!.agents' ':!docs'
    do: "agent: Substitua o uso de pickle.load/pickle.loads por safetensors (tensores), ONNX ou skops (scikit-learn) para prevenir execução remota de código (RCE). joblib/pickle só para artefatos produzidos internamente, com assinatura Sigstore verificada antes do load; nunca de fonte externa."
    verify: |
      ! sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" python || ! git grep -q --untracked -E "pickle\.loads?\(" -- '*.py' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/__tests__/**' ':!.agents' ':!docs'

  - id: MLE-03
    title: Referência canônica do acervo de Machine Learning no AGENTS.md
    when: 'sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" python && ! grep -q ''guia-produtizacao-ml-clean-code-apis'' AGENTS.md'
    do: "agent: Adicione em AGENTS.md a referência canônica aos guias de Machine Learning Engineering em .agents/ai-guides/guides/machine-learning/guia-produtizacao-ml-clean-code-apis.md (e demais guias de guides/machine-learning/)."
    verify: "grep -q 'guia-produtizacao-ml-clean-code-apis' AGENTS.md"
```

---

## 📚 Sumário Executivo

1. **A Ruptura do Paradigma: Do Notebook para Produção**
2. **Clean Code & Padrões de Projeto para Cientistas de Dados**
3. **Prevenção Ativa de Data Leakage no Pré-Processamento**
4. **Behavioral Testing: Testes de Invariantes e Perturbação de Modelos**
5. **APIs Assíncronas de Inferência com FastAPI e Pydantic V2**
6. **Empacotamento de Pipelines e Criação de SDKs Internos**
7. **Checklist de Homologação para Deploys de Inferência**

---

## 1. A Ruptura do Paradigma: Do Notebook para Produção

Jupyter Notebooks são ferramentas excepcionais para exploração de dados, prototipagem rápida e visualização ad-hoc. Contudo, **notebooks são proibidos como artefato de execução em ambientes de produção**.

### Os 4 Vícios Clássicos de Notebooks que Quebram Produção:
1. **Estado Mutável Global Oculto:** Células executadas fora de ordem mantêm variáveis antigas em memória, tornando a reprodutibilidade impossível.
2. **Ausência de Controle de Tipos e Contratos:** Entradas assumem formatos implícitos (`dict`, `pandas.DataFrame` sem schema) que quebram com variações mínimas de schema em produção.
3. **Ausência de Tratamento de Exceções e Timeouts:** Falhas de rede ou entradas inesperadas causam *Kernel Crash* em vez de respostas HTTP estruturadas.
4. **Vazamento de Dados Silencioso (*Data Leakage*):** Cálculos globais de normalização (como média ou desvio padrão aplicados sobre o dataset inteiro antes do split) superestimam artificialmente a acurácia do modelo no laboratório.

```mermaid
graph LR
    subgraph "Ambiente de Exploração (Lab)"
        NB[Jupyter Notebook] --> Exp[Exploração / EDA]
        Exp --> MVP[Treino Preliminar]
    end

    subgraph "Engenharia de Produção (Refatoração Canônica)"
        MVP --> Mod[Modularização em Python Scripts]
        Mod --> Typ[Tipagem Estrita Pydantic V2]
        Typ --> Test[Behavioral Testing & Pytest]
        Test --> API[FastAPI Async Service]
    end
```

---

## 2. Clean Code & Padrões de Projeto para Cientistas de Dados

O código de Machine Learning deve respeitar rigorosamente os padrões de engenharia de software corporativa:

### 2.1. Estrutura Modular Canônica de um Projeto de ML
```text
meu-modelo-ml/
├── pyproject.toml             # Gerenciamento determinístico com uv/poetry
├── README.md                  # Contexto de negócio e métricas alvo
├── src/
│   └── meu_modelo/
│       ├── __init__.py
│       ├── config.py          # Hiperparâmetros, seeds e paths centralizados
│       ├── schemas.py         # Modelos Pydantic V2 para entrada/saída
│       ├── data/
│       │   ├── loader.py      # Ingestão de dados bruta
│       │   └── preprocessor.py# Transformações estatísticas (fit/transform isolados)
│       ├── models/
│       │   ├── train.py       # Loop determinístico de treinamento
│       │   └── evaluate.py    # Cálculo de métricas (F1, ROC-AUC, RMSE)
│       └── api/
│           ├── app.py         # Entrypoint FastAPI
│           └── routes.py      # Endpoints /predict, /healthz, /readyz
└── tests/
    ├── unit/                  # Testes unitários de transformações
    ├── integration/           # Testes de rotas de API e contratos
    └── behavioral/            # Testes de invariantes e robustez estatística
```

### 2.2. Fixação Compulsória de Seeds Aleatórias
Todo processo estocástico (separação de folds, inicialização de pesos, sampling, regularização) deve receber explicitamente um seed determinístico:

```python
# src/meu_modelo/config.py
import random
import os
import numpy as np

GLOBAL_SEED: int = 42

def enforce_reproducibility(seed: int = GLOBAL_SEED) -> None:
    """Garante reprodutibilidade matemática em todos os frameworks."""
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    np.random.seed(seed)
    try:
        import torch
        torch.manual_seed(seed)
        torch.cuda.manual_seed_all(seed)
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False
    except ImportError:
        pass
```

---

## 3. Prevenção Ativa de Data Leakage no Pré-Processamento

*Data Leakage* ocorre quando informações do conjunto de teste ou de instantes futuros vazam para o conjunto de treinamento durante o pré-processamento.

### Regra Soberana de Isolamento:
> **O estimador DEVE aprender estatísticas APENAS no conjunto de treino (`fit`), aplicando-as cegamente na validação/teste (`transform`).**

```python
# ❌ INCORRETO: vazamento de média/escala para o conjunto de teste
from sklearn.preprocessing import StandardScaler
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X) # Erro: o teste influenciou a média e desvio!
X_train, X_test, y_train, y_test = train_test_split(X_scaled, y)

# ✅ CORRETO: Pipeline hermético sem vazamento
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestClassifier

pipeline = Pipeline([
    ("scaler", StandardScaler()),
    ("classifier", RandomForestClassifier(random_state=42))
])

# O scaler ajusta média/desvio APENAS com X_train
pipeline.fit(X_train, y_train)

# O teste é avaliado com as médias congeladas do treino
y_pred = pipeline.predict(X_test)
```

---

## 4. Behavioral Testing: Testes de Invariantes e Perturbação

Métricas estáticas agregadas (Acurácia, F1-Score) são insuficientes para garantir a confiabilidade de um modelo em produção. Em conformidade com a metodologia **CheckList (Ribeiro et al.)**, os modelos devem passar por três categorias de testes comportamentais automatizados no CI/CD:

### 4.1. Teste de Invariância (Invariance Test - INV)
Adições ou perturbações em atributos que não deveriam influenciar a predição não podem alterar o output do modelo.
- *Exemplo:* Em análise de sentimento, alterar o nome de uma pessoa ou o dia da semana não deve alterar a polaridade do texto.

```python
def test_model_invariance_sentiment():
    model = load_production_model()
    text_a = "O atendimento no hospital de São Paulo foi excelente."
    text_b = "O atendimento no hospital de Curitiba foi excelente."

    prob_a = model.predict_proba([text_a])[0][1]
    prob_b = model.predict_proba([text_b])[0][1]

    # A diferença de probabilidade deve ser insignificante (< 1%)
    assert abs(prob_a - prob_b) < 0.01, f"Violação de invariância geográfica: {prob_a} vs {prob_b}"
```

### 4.2. Teste Direcional (Directional Expectation Test - DIR)
Mudanças monotônicas conhecidas em atributos devem obrigatoriamente mover a predição na direção esperada.
- *Exemplo:* Em modelos de concessão de crédito, aumentar a renda comprovada do cliente (mantendo todas as outras variáveis fixas) não pode diminuir seu score de crédito.

```python
def test_credit_score_directional_income():
    model = load_production_model()
    cliente_base = {"idade": 35, "dividas": 1000.0, "renda_mensal": 5000.0}
    cliente_maior_renda = {"idade": 35, "dividas": 1000.0, "renda_mensal": 15000.0}

    score_base = model.predict_score(cliente_base)
    score_maior_renda = model.predict_score(cliente_maior_renda)

    assert score_maior_renda >= score_base, "Aumento de renda resultou em diminuição de score!"
```

### 4.3. Teste de Perturbação Mínima (Minimum Functionality Test - MFT)
Casos de borda extremos e óbvios com rótulo inequívoco devem ser acertados com 100% de confiança pelo modelo.

---

## 5. APIs Assíncronas de Inferência com FastAPI e Pydantic V2

Modelos de ML em produção devem ser servidos por microserviços assíncronos de alta performance com contratos de entrada e saída fortemente tipados.

### 5.1. Padrão Canônico de Implementação da API
```python
# src/meu_modelo/api/app.py
import asyncio
from contextlib import asynccontextmanager
from typing import List
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, Field, field_validator
import numpy as np

# Schemas de Entrada e Saída fortemente tipados
class InferenceFeatures(BaseModel):
    idade: int = Field(..., ge=18, le=120, description="Idade do proponente em anos")
    renda_mensal: float = Field(..., gt=0.0, description="Renda mensal líquida comprovada")
    valor_solicitado: float = Field(..., gt=0.0, description="Valor do crédito solicitado")
    score_bureaus: float = Field(..., ge=0.0, le=1000.0, description="Score externo")

    model_config = {
        "json_schema_extra": {
            "example": {
                "idade": 34,
                "renda_mensal": 8500.0,
                "valor_solicitado": 25000.0,
                "score_bureaus": 780.0
            }
        }
    }

class PredictionResponse(BaseModel):
    aprovado: bool
    probabilidade_default: float = Field(..., ge=0.0, le=1.0)
    versao_modelo: str

# Ciclo de vida: carregar pesos do modelo UMA VEZ na inicialização
model_store = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Carregamento seguro na subida do container
    from meu_modelo.models.loader import load_safetensors_model
    model_store["model"] = load_safetensors_model()
    model_store["version"] = "1.4.0"
    yield
    # Limpeza de recursos na finalização
    model_store.clear()

app = FastAPI(title="Serviço de Inferência de Crédito", lifespan=lifespan)

@app.get("/healthz", status_code=status.HTTP_200_OK)
def healthz():
    """Liveness probe: processo está vivo."""
    return {"status": "healthy"}

@app.get("/readyz", status_code=status.HTTP_200_OK)
def readyz():
    """Readiness probe: modelo carregado e pronto para inferência."""
    if "model" not in model_store or model_store["model"] is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Modelo não inicializado")
    return {"status": "ready", "version": model_store["version"]}

@app.post("/predict", response_model=PredictionResponse)
async def predict(payload: InferenceFeatures):
    """Inferência em tempo real com validação estrita."""
    model = model_store.get("model")
    if not model:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Modelo indisponível")

    # Extração de vetor conforme contrato interno
    features = np.array([[
        payload.idade,
        payload.renda_mensal,
        payload.valor_solicitado,
        payload.score_bureaus
    ]])

    raw_probs = await asyncio.to_thread(model.predict_proba, features)
    prob = float(raw_probs[0][1])
    return PredictionResponse(
        aprovado=prob < 0.15,
        probabilidade_default=round(prob, 4),
        versao_modelo=model_store["version"]
    )
```

---

## 6. Empacotamento de Pipelines e Criação de SDKs Internos

Quando múltiplos serviços consomem o mesmo modelo ou pipeline de pré-processamento, **é proibido copiar e colar código de transformação**.

1. **Empacotamento como Biblioteca Python:**
   - Centralize o pipeline em um pacote interno versionado via `pyproject.toml`.
   - Utilize SemVer estrito: `MAJOR` para quebra de contrato de features, `MINOR` para novos estimadores retrocompatíveis, e `PATCH` para otimização de performance.
2. **Distribuição via Repositório Privado:**
   - Compile wheels (`python -m build`) e publique em repositório interno (Nexus, Artifact Registry, AWS CodeArtifact).
   - O serviço de inferência importa a biblioteca como dependência de runtime:
     ```toml
     [project]
     dependencies = ["minha-empresa-ml-credit>=1.4.0,<2.0.0"]
     ```
     (`dependencies` é array de strings PEP 508: https://packaging.python.org/en/latest/specifications/pyproject-toml/, acesso em 2026-12-07)

---

## 7. Checklist de Homologação para Deploys de Inferência

Antes de submeter código de ML para o branch principal ou homologar deploy de inferência, valide:

- [ ] **Zero Notebooks em Produção:** Nenhum `.ipynb` faz parte do runtime de inferência.
- [ ] **Seeds Determinísticas:** Todas as operações aleatórias recebem seed explícita centralizada.
- [ ] **Sem Data Leakage:** Scalers e encoders foram ajustados (`fit`) estritamente sobre o conjunto de treino.
- [ ] **Contrato Tipado Pydantic:** Todos os payloads de entrada e saída possuem validação estrita com limites (`Field(ge=..., le=...)`).
- [ ] **Behavioral Testing Verde:** Testes de Invariância (INV) e Direcionais (DIR) executados e aprovados via Pytest.
- [ ] **Probes `/healthz` e `/readyz`:** O serviço responde `503` no `/readyz` até que os pesos estejam integralmente carregados na memória RAM/VRAM.
- [ ] **Zero Pickles Inseguros:** Pesos serializados em `safetensors` (tensores), ONNX ou `skops` (scikit-learn); `joblib`/pickle só para artefatos internos com assinatura Sigstore verificada antes do load, nunca de fonte externa.
