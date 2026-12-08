---
description: "Machine Learning Engineering & MLOps (DVC, MLflow, FastAPI/vLLM, Drift KS/PSI, Pandera e segurança de modelos)."
trigger: model_decision
paths: ["**/ml/**", "**/models/**", "**/pipelines/**", "**/training/**", "**/inference/**", "**/notebooks/**", "dvc.yaml", "params.yaml", "**/*.ipynb"]
globs: ["**/ml/**", "**/models/**", "**/pipelines/**", "**/training/**", "**/inference/**", "**/notebooks/**", "dvc.yaml", "params.yaml", "**/*.ipynb"]
---

# Checklist Canônico de Machine Learning Engineering & MLOps (`.agents/rules/machine-learning.md`)

<!-- Fonte canônica: templates/rules/machine-learning.md (guides/machine-learning/guia-produtizacao-ml-clean-code-apis.md) — instalado por MLE-01 -->

Regra sob demanda (`model_decision`): aplique este checklist antes de comitar, promover ou homologar qualquer pipeline de dados, modelo de Machine Learning ou API de inferência. Guia completo em `.agents/ai-guides/guides/machine-learning/guia-produtizacao-ml-clean-code-apis.md`.

---

### 1. Integridade de Código & Reprodutibilidade
- [ ] **Zero Notebooks em Produção:** Nenhum arquivo `.ipynb` faz parte do runtime de inferência.
- [ ] **Seeds Determinísticas:** Todas as chamadas pseudo-aleatórias (`random`, `numpy`, `torch`) possuem seed explícita e centralizada.
- [ ] **Sem Data Leakage:** Estimadores de pré-processamento executam `fit()` estritamente no conjunto de treino.
- [ ] **Behavioral Testing Ativo:** Suíte de testes contém validações de Invariância (INV) e Direcionais (DIR).

### 2. Contratos & Validação de Dados
- [ ] **Schemas Pydantic V2:** Payloads de entrada e saída de inferência são fortemente tipados com limites numéricos (`ge`, `le`).
- [ ] **Contratos de Dados na Borda:** Datasets de ingestão são validados com Pandera ou Great Expectations.
- [ ] **Zero PII Exposta:** Dados pessoais (CPF, RG, e-mail) foram anonimizados ou excluídos das camadas de treino.

### 3. Rastreabilidade da Tríade Imutável
- [ ] **Versionamento DVC:** Datasets pesados estão vinculados via DVC em storage remoto (`s3://`, `gs://`), sem binários soltos no Git.
- [ ] **MLflow Tracking & Registry:** Experimentos registrados com parâmetros, métricas e artefato assinado no Model Registry.
- [ ] **Vinculação Tripla:** Todo deploy em produção mapeia Git SHA + DVC Hash + MLflow Run ID.

### 4. Inferência & Alta Performance
- [ ] **FastAPI Assíncrono:** Endpoints `/predict` operam com ciclo de vida `lifespan` carregando pesos uma única vez.
- [ ] **Probes de Prontidão:** O endpoint `/readyz` bloqueia tráfego até que os pesos estejam completamente carregados em RAM/VRAM.
- [ ] **Aceleração Homologada:** Modelos densos utilizam ONNX Runtime ou TensorRT; aplicações LLM utilizam vLLM com quantização.

### 5. Segurança & Privacy by Design
- [ ] **Zero Pickles Inseguros:** Pesos em `safetensors` (tensores), ONNX ou `skops` (scikit-learn); `joblib`/pickle só para artefatos internos com assinatura Sigstore verificada antes do load, nunca de fonte externa.
- [ ] **Proteção OWASP ML:** Defesas ativas contra envenenamento de dados e injeção de prompt em modelos generativos.
