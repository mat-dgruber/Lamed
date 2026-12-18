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
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Autenticação via AWS OIDC Role
        uses: aws-actions/configure-aws-credentials@dc15517bef6b1d2dbba9c6871a971c61ecfbc08e # v6.3.2
        with:
          role-to-assume: arn:aws:iam::123456789012:role/github-actions-production-deploy
          aws-region: us-east-1
          audience: sts.amazonaws.com

      - name: Publicar Artefato
        run: |
          aws s3 cp build/ s3://meu-bucket-producao/ --recursive
```

---

## 3. Fixação Estrita por SHA de Commit (Action Pinning)

Tags do Git (ex.: `@v4`, `@v4.1.0`) são ponteiros mutáveis. Caso a conta de um mantenedor seja comprometida, a tag pode ser movida para apontar para um commit contendo código malicioso que rouba variáveis de ambiente ou injeta backdoors.

### Regra Mandatória:
Toda Action de terceiros **DEVE** ser fixada pelo hash de commit completo de 40 caracteres, acompanhada de um comentário legível indicando a versão semântica:

```yaml
# ❌ PROIBIDO: Mutável e vulnerável a supply chain attacks
- uses: actions/setup-node@v7

# ✅ MANDATÓRIO: Imutável e criptograficamente verificado
- uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
```

> SHAs deste guia são ilustrativos (resolvidos via `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` em 2026-12-07); mantenha-os atualizados com Dependabot/Renovate (`pinDigests`) ou `pinact`.

**Imposição por policy:** habilite em Enterprise/Organização/Repositório → *Actions* → política de actions permitidas a exigência de SHA completo (workflow com action não fixada falha) e use entradas com prefixo `!` para bloquear actions ou versões comprometidas (https://github.blog/changelog/2025-08-15-github-actions-policy-now-supports-blocking-and-sha-pinning-actions/, acesso em 2026-12-07).

**Caso real (CVE-2026-33634):** em 2026-03-19 76 das 77 tags de `aquasecurity/trivy-action` e todas as 7 de `aquasecurity/setup-trivy` foram reescritas com um infostealer de segredos de CI. Ficou imune quem fixou SHA de commit seguro, mas o pin de `trivy-action` anterior a 2025-04-09 ainda puxava `setup-trivy` por tag: audite também as dependências transitivas da action (https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23, acesso em 2026-12-07).

---

## 4. Segurança da Cadeia de Suprimentos (Supply Chain Security)

### 4.1. Conformidade SLSA (Supply-chain Levels for Software Artifacts)
Todos os pipelines de build para pacotes públicos ou serviços de missão crítica devem alcançar conformidade mínima **SLSA v1.2 Build L3** (plataforma de build hospedada e endurecida; avalie também o Source track da v1.2 para repositórios críticos — https://slsa.dev/spec/v1.2/build-track-basics, acesso em 2026-12-07):
- **Build em plataforma isolada e efêmera:** Sem dependência de estados herdados no host.
- **Proveniência Criptografada e Não-Falsificável:** Emissão de declarações de proveniência atestando qual repositório, commit e pipeline geraram o binário.

### 4.2. Geração de SBOM (Software Bill of Materials)
Toda imagem de contêiner ou binário gerado pelo pipeline corporativo deve conter um SBOM emitido no formato padrão **CycloneDX** ou **SPDX**:

```bash
# Geração automatizada de SBOM em CI via Syft (`syft packages` está depreciado em favor de `syft scan`:
# https://github.com/anchore/syft, acesso em 2026-12-07)
syft scan dir:. -o cyclonedx-json=sbom.json
```

### 4.3. Assinatura de Imagens via Sigstore / Cosign
Imagens de contêiner publicadas em registries corporativos devem ser assinadas sem a necessidade de chaves assimétricas estáticas (Keyless Signing via Cosign e Fulcio/Rekor):

```bash
# Assinatura de imagem em GitHub Actions usando o token OIDC do job.
# Assine pelo digest (tag é mutável); DIGEST vem do output `digest` do docker/build-push-action.
# Fonte: https://github.com/sigstore/cosign/blob/main/doc/cosign_sign.md (acesso em 2026-12-07)
cosign sign --yes "ghcr.io/empresa/meu-servico@${DIGEST}"
```

### 4.4. Artifact Attestations Nativas do GitHub
Alternativa sem setup próprio de Sigstore: a action `actions/attest` gera proveniência assinada vinculada ao digest e o deploy a verifica antes de promover (https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations, acesso em 2026-12-07):

```yaml
jobs:
  build:
    permissions:
      id-token: write
      contents: read
      attestations: write
      packages: write
    steps:
      # ... docker/build-push-action com `id: push`
      - name: Gerar attestation de proveniência
        uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4.2.2
        with:
          subject-name: ghcr.io/empresa/meu-servico
          subject-digest: ${{ steps.push.outputs.digest }}
          push-to-registry: true
```

```bash
# No pipeline de deploy: falha se a imagem não tiver proveniência do repositório esperado
gh attestation verify "oci://ghcr.io/empresa/meu-servico@${DIGEST}" -R empresa/meu-servico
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
        PodV1["Pods Versão Estável (v1.0) - 90% Tráfego"]
        PodV2["Pods Versão Canary (v1.1) - 10% → 50% → 100%"]
        Prometheus["Prometheus (Monitora taxa de erro e latência)"]
    end

    Git -->|Reconciliação| Argo
    Argo -->|Rollout Progressivo| Cluster
    Service --> PodV1
    Service --> PodV2
    PodV2 -.->|Métricas| Prometheus
    Prometheus -->|Aborta se 5xx > 0,1% ou p99 > +10%| Argo
```

### Protocolo de Promoção Canary:
1. Inicia com 10% do tráfego direcionado para os pods da nova versão.
2. Analisa métricas do Prometheus durante 5 minutos:
   - Taxa de erro HTTP 5xx deve permanecer $\le 0.1\%$.
   - Latência p99 não pode aumentar mais que 10% em relação à baseline estável.
3. Se as métricas estiverem verdes, avança o tráfego para 50%, repete a análise e completa para 100%.
4. Caso haja violação de métricas, o Argo Rollout executa **rollback automático e imediato em menos de 30 segundos**.

### Protocolo Pós-Rollback no Registry de Contêineres
- **Nunca confie apenas em reverter a tag `:latest`:** ferramentas de atualização automática continuam baixando tags semver defeituosas (ex.: `1.12.1`, `1.12.2`) enquanto permanecerem publicadas no registry.
- Ao reverter uma release defeituosa: (1) coloque em quarentena/revogue ou bloqueie as tags semver comprometidas no registry (ou publique imediatamente um patch corretivo); (2) emita advisory explícito aos consumidores; e (3) mantenha deployments de produção fixados por digest (`@sha256:...`).

---

## 6. Checklist de Homologação de Pipelines CI/CD

Utilize este checklist em sessões de code review antes de aprovar novos workflows:
- [ ] O workflow possui permissões mínimas no token (`permissions: contents: read`)?
- [ ] Todas as Actions de terceiros estão fixadas por commit SHA completo de 40 dígitos?
- [ ] O pipeline utiliza OIDC para autenticação com provedores de nuvem (zero chaves estáticas)?
- [ ] Todos os jobs contêm `timeout-minutes` explícito configurado?
- [ ] Etapas de build geram SBOM no padrão CycloneDX e atestam proveniência?
- [ ] Imagens de contêiner geradas são assinadas via Cosign e referenciadas por digest (`@sha256:...`) em produção?
- [ ] A estratégia de deploy prevê rollback automático, protocolo de quarentena/revogação de tags defeituosas no registry e observabilidade em tempo real?
- [ ] Pipelines de deploy estático/storage excluem explicitamente `.git/`, `.env*` e backups (`gcloud storage rsync -x`, `aws s3 sync --exclude`)?

---

## 7. Higiene de Deploy Estático e Cloud Storage (GCS / S3)

Pipelines que sincronizam builds web para buckets de armazenamento ou docroots nunca devem publicar metadados de repositório ou arquivos de configuração:
- **Exclusão Obrigatória de `.git/` e `.env*`:** Utilize flags explícitas de exclusão no sync (`gcloud storage rsync -x "^\.git/|^\.env"` ou `aws s3 sync --exclude ".git/*" --exclude ".env*" --exclude "bkp/*"`).
- **Zero Listagem Pública (`allUsers` / `allAuthenticatedUsers`):** Buckets não podem conceder `storage.objects.list` público; documentos sensíveis (NFs, PDFs, contratos) devem residir em buckets privados servidos via Signed URLs de curta duração.
- **Transporte Edge/TLS:** O Load Balancer/Ingress deve forçar redirect `HTTP → HTTPS` e possuir certificado com SAN validado para cada domínio atendido.
