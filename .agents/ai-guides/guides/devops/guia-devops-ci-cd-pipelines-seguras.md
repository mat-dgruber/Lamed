# Guia Normativo: CI/CD Defensivo, Segurança de Pipelines & Deployments Zero-Downtime

Este guia estabelece os requisitos mandatórios para a construção, manutenção e auditoria de esteiras de Integração Contínua (CI) e Entrega Contínua (CD) na Casa Publicadora Brasileira.

---

## 1. Princípios Fundamentais do CI/CD Corporativo

1. **Reprodutibilidade Determinística:** Builds devem ser imutáveis e herméticos. O mesmo commit deve gerar exatamente o mesmo binário/artefato independentemente da máquina ou horário de execução.
2. **Zero Long-Lived Credentials:** Proibido armazenar chaves de acesso estáticas (`AWS_ACCESS_KEY_ID`, `GCP_SA_KEY`, service accounts permanentes) nas variáveis de ambiente do repositório. Toda autenticação com provedores de nuvem deve ocorrer via federação OIDC com tokens de curta duração (máximo 1 hora).
3. **Imutabilidade de Artefatos:** Artefatos gerados pelo CI são construídos uma única vez, testados, assinados criptograficamente e promovidos entre ambientes (Staging $\to$ Produção) sem recompilação.
4. **Deployments Zero-Downtime:** Qualquer deploy em ambiente produtivo deve suportar transição progressiva sem interrupção de serviço, utilizando estratégias Canary ou Blue-Green.

---

## 2. Federação de Identidade OIDC (OpenID Connect)

O uso de chaves estáticas é a causa número um de vazamentos de credenciais corporativas. O CI/CD corporativo utiliza autenticação baseada em OIDC:

```mermaid
sequenceDiagram
    autonumber
    participant Runner as GitHub Actions Runner
    participant Provider as GitHub OIDC Token Broker
    participant Cloud as Cloud IAM (AWS / GCP / Azure)
    participant Workload as Workload Cloud / K8s

    Runner->>Provider: 1. Solicita OIDC JSON Web Token (JWT) assinado
    Provider-->>Runner: 2. Retorna JWT contendo claims (repo, branch, commit)
    Runner->>Cloud: 3. Apresenta JWT ao provedor de nuvem via AssumeRoleWithWebIdentity
    Cloud->>Cloud: 4. Valida assinatura e condições das claims (Trust Policy)
    Cloud-->>Runner: 5. Emite credenciais temporárias de curta duração (15m - 1h)
    Runner->>Workload: 6. Executa deploy utilizando credenciais efêmeras
```

### Exemplo Normativo: GitHub Actions com AWS OIDC

```yaml
name: Deploy Producao (Zero Long-Lived Secrets)

on:
  push:
    branches: [main]

permissions:
  id-token: write   # Mandatório para requisição do token OIDC JWT
  contents: read    # Menor privilégio possível para clonagem de código

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15 # Mandatório: previne job travado consumindo minutos

    steps:
      - name: Checkout do Código com SHA Pinning
        uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2

      - name: Autenticação via AWS OIDC Role
        uses: aws-actions/configure-aws-credentials@e3ddf14a3dc1500a1dc4075d6ae83be64f73905c # v4.0.2
        with:
          role-to-assume: arn:aws:iam::123456789012:role/github-actions-production-deploy
          aws-region: us-east-1
          audience: sts.amazonaws.com

      - name: Publicar Artefato
        run: |
          aws s3 cp build/ s3://meu-bucket-producao/ --recursive
```

---

## 3. Fixação Estrita por SHA-256 (Action Pinning)

Tags do Git (ex.: `@v4`, `@v4.1.0`) são ponteiros mutáveis. Caso a conta de um mantenedor seja comprometida, a tag pode ser movida para apontar para um commit contendo código malicioso que rouba variáveis de ambiente ou injeta backdoors.

### Regra Mandatória:
Toda Action de terceiros **DEVE** ser fixada pelo hash de commit completo de 40 caracteres, acompanhada de um comentário legível indicando a versão semântica:

```yaml
# ❌ PROIBIDO: Mutável e vulnerável a supply chain attacks
- uses: actions/setup-node@v4

# ✅ MANDATÓRIO: Imutável e criptograficamente verificado
- uses: actions/setup-node@1e60f638913f86174d6645d1f677d73ea8d49add # v4.0.2
```

---

## 4. Segurança da Cadeia de Suprimentos (Supply Chain Security)

### 4.1. Conformidade SLSA (Supply-chain Levels for Software Artifacts)
Todos os pipelines de build para pacotes públicos ou serviços de missão crítica devem alcançar conformidade mínima **SLSA Level 3**:
- **Build em plataforma isolada e efêmera:** Sem dependência de estados herdados no host.
- **Proveniência Criptografada e Não-Falsificável:** Emissão de declarações de proveniência atestando qual repositório, commit e pipeline geraram o binário.

### 4.2. Geração de SBOM (Software Bill of Materials)
Toda imagem de contêiner ou binário gerado pelo pipeline corporativo deve conter um SBOM emitido no formato padrão **CycloneDX** ou **SPDX**:

```bash
# Geração automatizada de SBOM em CI via Syft
syft packages dir:. -o cyclonedx-json=sbom.json
```

### 4.3. Assinatura de Imagens via Sigstore / Cosign
Imagens de contêiner publicadas em registries corporativos devem ser assinadas sem a necessidade de chaves assimétricas estáticas (Keyless Signing via Cosign e Fulcio/Rekor):

```bash
# Assinatura de imagem em GitHub Actions usando o token OIDC do job
cosign sign --yes ghcr.io/empresa/meu-servico:sha-11bd719
```

---

## 5. Estratégias de Deploy Zero-Downtime

Para evitar indisponibilidade durante atualizações de versão, adota-se GitOps com **ArgoCD** e **Argo Rollouts**:

```mermaid
flowchart LR
    subgraph GitOps["GitOps Control Loop"]
        Git["Git Repo (Manifestos K8s)"]
        Argo["ArgoCD Controller"]
    end

    subgraph Cluster["Kubernetes Cluster"]
        Service["K8s Service"]
        PodV1["Pods Versão Estável (v1.0) - 80% Tráfego"]
        PodV2["Pods Versão Canary (v1.1) - 20% Tráfego"]
        Prometheus["Prometheus (Monitora taxa de erro e latência)"]
    end

    Git -->|Reconciliação| Argo
    Argo -->|Rollout Progressivo| Cluster
    Service --> PodV1
    Service --> PodV2
    PodV2 -.->|Métricas| Prometheus
    Prometheus -->|Threshold de Erro > 1%| Argo
```

### Protocolo de Promoção Canary:
1. Inicia com 10% do tráfego direcionado para os pods da nova versão.
2. Analisa métricas do Prometheus durante 5 minutos:
   - Taxa de erro HTTP 5xx deve permanecer $\le 0.1\%$.
   - Latência p99 não pode aumentar mais que 10% em relação à baseline estável.
3. Se as métricas estiverem verdes, avança o tráfego para 50%, repete a análise e completa para 100%.
4. Caso haja violação de métricas, o Argo Rollout executa **rollback automático e imediato em menos de 30 segundos**.

---

## 6. Checklist de Homologação de Pipelines CI/CD

Utilize este checklist em sessões de code review antes de aprovar novos workflows:
- [ ] O workflow possui permissões mínimas no token (`permissions: contents: read`)?
- [ ] Todas as Actions de terceiros estão fixadas por commit SHA completo de 40 dígitos?
- [ ] O pipeline utiliza OIDC para autenticação com provedores de nuvem (zero chaves estáticas)?
- [ ] Todos os jobs contêm `timeout-minutes` explícito configurado?
- [ ] Etapas de build geram SBOM no padrão CycloneDX e atestam proveniência?
- [ ] Imagens de contêiner geradas são assinadas via Cosign?
- [ ] A estratégia de deploy prevê rollback automático e observabilidade em tempo real?
