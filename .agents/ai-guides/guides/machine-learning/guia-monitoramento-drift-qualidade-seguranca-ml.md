# 🛡️ Guia Canônico: Observabilidade de Modelos, Detecção de Drift, Contratos de Dados & Segurança (OWASP ML)

<div align="center">

[![Fase](https://img.shields.io/badge/Fase-04%20Monitoramento%20%26%20Segurança-8B5CF6?style=for-the-badge)](README.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-10B981?style=for-the-badge)](README.md)
[![Segurança](https://img.shields.io/badge/Segurança-OWASP%20ML%20%7C%20LGPD-10B981?style=for-the-badge)](README.md)

<p align="center">
  <b>Manual normativo corporativo para observabilidade contínua de modelos em produção, detecção estatística de Data Drift e Concept Drift (KS-test, PSI, Evidently AI), contratos de dados com Pandera/Great Expectations, conformidade Privacy by Design (LGPD/GDPR) e blindagem contra OWASP ML & LLM Security.</b>
</p>

</div>

---

## 📚 Sumário Executivo

1. **A Falha Silenciosa de ML: Por Que Monitorar Infraestrutura Não Basta**
2. **Taxonomia do Drift: Covariate Shift, Concept Drift e Prior Shift**
3. **Métricas e Testes Estatísticos Canônicos (KS, Chi-Square, PSI)**
4. **Monitoramento de Drift em Embeddings e Evidently AI**
5. **Contratos de Dados (Data Contracts) com Pandera e Great Expectations**
6. **Privacy by Design, LGPD/GDPR & Dados Sintéticos para Testes**
7. **Segurança Defensiva de ML: Blindagem contra OWASP ML & LLM Top 10**
8. **Checklist de Homologação de Observabilidade e Segurança**

---

## 1. A Falha Silenciosa de ML: O Falso Positivo da Infraestrutura

Em sistemas distribuídos tradicionais, o monitoramento de infraestrutura (CPU, memória, latência p99, taxa de erro HTTP 5xx) garante que o sistema está saudável. Em Machine Learning, **um modelo pode estar respondendo HTTP 200 em 5 milissegundos com 0% de erro de infraestrutura e errando 100% das decisões de negócio**.

### As 3 Dimensões da Observabilidade de ML:
```mermaid
graph TD
    Obs[Observabilidade Integral de ML] --> Infra[1. Telemetria de Infraestrutura<br/>- CPU / GPU / VRAM<br/>- Latência p50/p95/p99<br/>- Throughput & HTTP Codes]
    Obs --> Data[2. Integridade & Data Drift<br/>- Nulos & Outliers<br/>- Divergência de Distribuição (PSI / KS)<br/>- Contratos de Dados]
    Obs --> Model[3. Performance de Decisão & Concept Drift<br/>- Taxa de Aprovação / Rejeição<br/>- Drift de Predições<br/>- Acurácia real via Ground Truth tardio]
```

---

## 2. Taxonomia do Drift: Como Modelos Degradam

O drift (deriva) ocorre quando o comportamento estatístico dos dados muda ao longo do tempo. Compreender a causa raiz é crucial para determinar a ação corretiva:

| Tipo de Drift | Definição Matemática | Causa no Mundo Real | Ação Corretiva Exigida |
| :--- | :--- | :--- | :--- |
| **Data Drift (Covariate Shift)** | $P(X)$ muda, mas $P(Y \mid X)$ permanece constante. | O perfil dos usuários mudou (ex.: expansão para nova região demográfica). | Retreinar o modelo com os novos dados de entrada para cobrir o novo domínio. |
| **Concept Drift** | $P(Y \mid X)$ muda, mas $P(X)$ permanece constante. | O significado do comportamento mudou (ex.: inflação alta altera o padrão de inadimplência para a mesma faixa de renda). | **Crítico:** Reestruturar features, reavaliar hipóteses e retreinar com pesos recentes. |
| **Prior Probability Shift** | $P(Y)$ muda sem necessariamente mudar $P(X \mid Y)$. | A taxa global da classe mudou (ex.: aumento generalizado de fraudes no mercado). | Ajustar os limiares de decisão (*decision threshold*) do classificador. |

---

## 3. Métricas e Testes Estatísticos Canônicos

Para detectar drift sem aguardar semanas pela chegada do rótulo real (*ground truth*), comparamos a distribuição dos dados de referência (treinamento) com a distribuição dos dados de inferência em produção.

### 3.1. Teste Kolmogorov-Smirnov (KS-Test) — Variáveis Numéricas Contínuas
O teste KS calcula a distância máxima entre as distribuições acumuladas (CDFs) de duas amostras independentes.
- Se o p-valor for menor que $\alpha = 0.05$, rejeita-se a hipótese nula de que os dados vêm da mesma distribuição.
- **Cuidado com volumes grandes:** com $n$ alto, o p-valor fica significativo até para diferenças irrelevantes (fadiga de alerta). Use amostra de tamanho fixo e decida também pelo tamanho de efeito (a própria `statistic` KS), com limiar calibrado por feature no histórico:

```python
# src/meu_modelo/monitoring/drift.py
from scipy.stats import ks_2samp
import numpy as np

def detect_numerical_drift(reference_data: np.ndarray, current_data: np.ndarray, alpha: float = 0.05) -> dict:
    """Calcula o teste Kolmogorov-Smirnov entre a referência e os dados atuais."""
    statistic, p_value = ks_2samp(reference_data, current_data)
    drift_detected = p_value < alpha
    return {
        "statistic": float(statistic),
        "p_value": float(p_value),
        "drift_detected": bool(drift_detected),
        "severity": "CRITICAL" if p_value < 0.01 else ("WARN" if drift_detected else "OK")
    }
```

### 3.2. Population Stability Index (PSI) — Padrão da Indústria
O PSI mede a magnitude da divergência entre duas distribuições contínuas ou discretizadas em *bins*:

$$\text{PSI} = \sum \left( \% \text{Atual} - \% \text{Referência} \right) \times \ln\left( \frac{\% \text{Atual}}{\% \text{Referência}} \right)$$

- **Matriz de Interpretação Canônica do PSI:**
  - $\text{PSI} < 0.10$: Distribuição estável. Nenhuma ação necessária.
  - $0.10 \le \text{PSI} < 0.25$: Drift moderado detectado. Recomenda-se investigar e agendar retreino.
  - $\text{PSI} \ge 0.25$: **Drift significativo.** Alerta imediato disparado; avaliar rollback ou retreino emergencial.
- **Bins vazios:** some um epsilon pequeno aos percentuais antes do $\ln$ para evitar $\ln(0)$ e divisão por zero.

---

## 4. Monitoramento de Drift em Embeddings e Evidently AI

Modelos modernos não processam apenas colunas tabulares, mas também vetores densos (*embeddings*) de texto, áudio ou imagem. Nesses cenários, testes unidimensionais falham.

### 4.1. Monitoramento com Evidently AI
O **Evidently AI** é a ferramenta padrão corporativa para compilação de relatórios automatizados de drift de dados e embeddings:

```python
# src/meu_modelo/monitoring/evidently_report.py
import pandas as pd
# API do Evidently >= 0.7 (os módulos legados `evidently.report`/`evidently.metric_preset` foram removidos).
# Fonte: https://docs.evidentlyai.com/faq/migration (acesso em 2026-12-06)
from evidently import Report
from evidently.presets import DataDriftPreset

def generate_evidently_drift_report(ref_df: pd.DataFrame, curr_df: pd.DataFrame, report_path: str):
    """Compila relatório executivo de drift com Evidently AI.

    Inclua a coluna-alvo nos DataFrames para que o drift do target entre no preset.
    """
    drift_report = Report([DataDriftPreset()])

    snapshot = drift_report.run(curr_df, ref_df)  # (current, reference)
    snapshot.save_html(report_path)
    print(f"Relatório visual de drift gravado em {report_path}")
```

---

## 5. Contratos de Dados (Data Contracts) com Pandera

Para evitar que anomalias silenciosas de schema quebrem o pipeline, implementamos **Contratos de Dados** na borda de ingestão usando **Pandera**:

```python
# src/meu_modelo/schemas/contracts.py
import pandera.pandas as pa  # namespace por backend; o top-level será depreciado (https://pandera.readthedocs.io/en/stable/, acesso em 2026-12-07)
from pandera.typing import Series

class CreditFeaturesContract(pa.DataFrameModel):
    """Contrato estrito de ingestão para pipeline de crédito."""
    idade: Series[int] = pa.Field(ge=18, le=120, nullable=False)
    renda_mensal: Series[float] = pa.Field(gt=0.0, nullable=False)
    score_bureaus: Series[float] = pa.Field(ge=0.0, le=1000.0, nullable=False)
    estado_civil: Series[str] = pa.Field(isin=["SOLTEIRO", "CASADO", "DIVORCIADO", "VIUVO"])

    class Config:
        strict = True # Bloqueia colunas não mapeadas no contrato
        coerce = True # Força coerção segura de tipos

def validate_ingestion_data(df):
    """Executa a validação de contrato antes de qualquer cálculo de feature."""
    return CreditFeaturesContract.validate(df, lazy=True)
```

---

## 6. Privacy by Design, LGPD/GDPR & Dados Sintéticos

Projetos de Machine Learning lidam rotineiramente com dados sensíveis de usuários. O desenvolvimento deve seguir os princípios de **Privacy by Design**:

### 6.1. Anonimização e K-Anonimato
- **Identificadores Diretos:** CPF, RG, Nome e E-mail devem ser removidos ou pseudonimizados com **HMAC-SHA256** (RFC 2104, https://www.rfc-editor.org/rfc/rfc2104, acesso em 2026-12-07) usando chave mantida em KMS/1Password e rotacionável antes de qualquer ingestão; hash simples (mesmo com salt) de espaço pequeno como CPF é revertido por força bruta. O resultado continua sendo dado pessoal pseudonimizado sob a LGPD.
- **K-Anonimato:** Um dataset é $k$-anônimo se qualquer combinação de quase-identificadores (ex.: CEP + Idade + Gênero) identifica no mínimo $k$ indivíduos distintos, impossibilitando a reidentificação direta.

### 6.2. Dados Sintéticos para Ambientes de Teste
É expressamente proibido exportar bases completas de produção com dados de clientes para testes locais. Utilize geradores de dados sintéticos estatisticamente fiéis:

```python
# Exemplo de geração segura de dados sintéticos para testes
from sdv.single_table import GaussianCopulaSynthesizer
from sdv.metadata import Metadata

def generate_synthetic_test_data(real_sample_df, num_rows: int = 1000):
    # SDV 2.x: metadata e I/O dos synthesizers usam dict {nome_tabela: DataFrame}
    data = {"amostra": real_sample_df}
    metadata = Metadata.detect_from_dataframes(data)

    synthesizer = GaussianCopulaSynthesizer(metadata)
    synthesizer.fit(data)

    # Gera dados com as mesmas correlações estatísticas, sem PII real
    return synthesizer.sample(num_rows=num_rows)["amostra"]
```

> API do SDV 2.x (`SingleTableMetadata` foi removida e o I/O unificado na v2.0.0): https://github.com/sdv-dev/SDV/releases/tag/v2.0.0 (acesso em 2026-12-07); exemplo validado com `sdv==2.2.0`.

---

## 7. Segurança Defensiva de ML: Blindagem contra OWASP ML & LLM

Sistemas de Machine Learning introduzem vetores de ataque específicos catalogados pelo **OWASP Machine Learning Security Top 10**:

### 7.1. Banimento do `pickle` em Favor de `safetensors`
O módulo padrão `pickle` do Python permite serializar código arbitrário. Carregar um arquivo `.pkl` não confiável permite **Execução Remota de Código (RCE)** imediata.

```python
# ❌ PROIBIDO: vulnerabilidade crítica de deserialização RCE
import pickle
model = pickle.load(open("weights.pkl", "rb"))

# ✅ CANÔNICO: Safetensors com garantia zero-code-execution
from safetensors.torch import load_file
tensors = load_file("model.safetensors")
```

### 7.2. Proteção contra Data Poisoning (Envenenamento de Dados)
Ataques de envenenamento inserem deliberadamente amostras maliciosas no dataset de treino para criar *backdoors* ou degradar a performance do modelo em categorias específicas.
- **Defesa:** Integridade via hashes de conteúdo do DVC (`.dvc`/`dvc.lock`, MD5 — hash não é assinatura; https://dvc.org/doc/user-guide/project-structure/dvc-files) + **assinatura** do manifesto com `cosign sign-blob` (Sigstore; https://github.com/sigstore/cosign/blob/main/doc/cosign_sign-blob.md) verificada antes do retreino (acesso em 2026-12-07), e checagem de integridade contra desvios estatísticos súbitos antes do retreinamento automático.

### 7.3. Proteção contra Injeção de Prompt & Jailbreak (LLMOps)
Para serviços consumindo Large Language Models, combine controles **determinísticos** (allowlist de ferramentas, schemas de saída validados, limites de escopo) com classificadores **probabilísticos** (Llama Guard, NeMo Guardrails) sobre entradas e saídas, prevenindo exfiltração de dados e desvios de persona. Mapeie os controles contra o OWASP Top 10 for LLM Applications 2026 (https://genai.owasp.org/top-10-for-llm-applications-2026/) e, em agentes/MCP, o OWASP Top 10 for Agentic Applications 2026 (https://genai.owasp.org/top-10-for-agentic-applications-2026/) (acesso em 2026-12-07).

---

## 8. Checklist de Homologação de Observabilidade e Segurança

- [ ] **Métricas Estatísticas Configuradas:** Testes de Kolmogorov-Smirnov e cálculo de PSI implementados sobre dados de inferência.
- [ ] **Limiares de Alerta de Drift:** Alertas automáticos configurados para $\text{PSI} \ge 0.10$ (atenção) e $\text{PSI} \ge 0.25$ (crítico).
- [ ] **Contratos de Dados na Borda:** Pandera ou Great Expectations validando schemas e limites numéricos antes do processamento.
- [ ] **Zero PII em Datasets de Treino:** CPF, RG e nomes anonimizados ou excluídos da camada Silver/Gold.
- [ ] **Dados Sintéticos em Testes:** Ambientes de desenvolvimento e CI usam estritamente dados sintéticos ou mascarados.
- [ ] **Pesos em Safetensors:** Nenhum modelo faz uso de `pickle.loads` em produção.
- [ ] **Defesa contra OWASP ML:** Proteção ativa contra envenenamento de dados e injeção de prompt em pipelines generativos.
