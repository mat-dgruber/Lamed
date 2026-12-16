# Guia Normativo: Infraestrutura como Código (IaC), Engenharia de Contêineres & Hardening Kubernetes

Este guia normativo padroniza a construção de imagens de contêiner imutáveis, a orquestração segura em clusters Kubernetes e o provisionamento declarativo via Infraestrutura como Código (OpenTofu / Terraform) na Casa Publicadora Brasileira.

---

## 1. Engenharia de Contêineres e Dockerfiles Defensivos

Contêineres não são máquinas virtuais; são processos isolados executados sobre o kernel do host. Falhas de configuração em contêineres abrem brechas imediatas de *container escape* e roubo de dados.

### 1.1. Princípios Mandatórios de Construção de Imagens
1. **Multi-Stage Builds:** Separe estritamente as etapas de compilação (com compiladores, SDKs e headers) da imagem final de execução (apenas o runtime mínimo).
2. **Imagens Base Ultra-Mínimas:** Adote prioritariamente imagens **Chainguard** (`cgr.dev/chainguard/*`) ou **Google Distroless** (`gcr.io/distroless/*`). Imagens Alpine só devem ser adotadas caso não haja suporte distroless, e imagens completas (Ubuntu/Debian) são proibidas em produção.
3. **Execução Estrita como Usuário Não-Root:** O processo principal NUNCA deve rodar com UID 0 (root). Utilize `USER nonroot:nonroot` ou UID numérico explícito $\ge 10001$.
4. **BuildKit Cache Mounts:** Utilize `--mount=type=cache` para gerenciar caches de pacotes (`npm`, `pip`, `go build`) sem persistir bytes transitórios nas camadas finais da imagem.
5. **Zero Vulnerabilidades Críticas:** A esteira de CI deve rodar `trivy image --severity HIGH,CRITICAL --exit-code 1` e falhar o build perante vulnerabilidades com correção disponível.
6. **Pinning por Digest Imutável (`@sha256:...`):** Em manifestos de produção, referencie imagens por digest criptográfico imutável (ex.: `ghcr.io/empresa/api:1.2.0@sha256:...`), proibindo tags mutáveis como `:latest`.

### 1.2. Dockerfile Canônico Corporativo (Exemplo Poliglota Node.js/TypeScript)

```dockerfile
# syntax=docker/dockerfile:1
# Em produção, fixe cada FROM por digest (ex.: node:22-trixie-slim@sha256:<digest>, resolvido com
# `docker buildx imagetools inspect`) e atualize via Dependabot/Renovate.
# Fonte: https://docs.docker.com/build/building/best-practices/ (acesso em 2026-12-07)

# ==========================================
# Etapa 1: Builder (Compilação e Resolução)
# ==========================================
# Mesma libc (glibc/Debian 13) e mesmo major do runtime distroless: addons nativos
# (bcrypt, sharp, engines do Prisma) compilados em musl (alpine) quebram no runtime.
# Fonte: https://github.com/GoogleContainerTools/distroless/blob/main/nodejs/README.md (acesso em 2026-12-06)
FROM node:22-trixie-slim AS builder

WORKDIR /app

# Otimização de camadas de cache
COPY package.json package-lock.json ./

# Cache mount para o gerenciador de pacotes
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include=dev

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build && npm prune --omit=dev

# ==========================================
# Etapa 2: Imagem Final de Produção (Distroless)
# ==========================================
FROM gcr.io/distroless/nodejs22-debian13:nonroot AS production

WORKDIR /app

# Copia apenas o necessário da etapa de build
COPY --from=builder --chown=nonroot:nonroot /app/package.json ./
COPY --from=builder --chown=nonroot:nonroot /app/node_modules/ ./node_modules/
COPY --from=builder --chown=nonroot:nonroot /app/dist/ ./dist/

# O distroless já executa com USER nonroot (UID 65532), mas declaramos explicitamente:
USER nonroot:nonroot

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

# Execução direta do processo sem passar por shell (PID 1 direto)
CMD ["dist/main.js"]
```

---

## 2. Hardening e Segurança em Kubernetes

### 2.1. Pod Security Standards: Nível `Restricted`
Todos os namespaces de aplicação em clusters Kubernetes corporativos devem aplicar o perfil `Restricted` dos Pod Security Standards:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: billing-service
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/enforce-version: latest
    pod-security.kubernetes.io/audit: restricted
    pod-security.kubernetes.io/warn: restricted
```

### 2.2. Manifest de Deployment Hardened e Resiliente

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: billing-api
  namespace: billing-service
  labels:
    app.kubernetes.io/name: billing-api
    app.kubernetes.io/part-of: cpb-platform
spec:
  replicas: 3
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 0 # Zero downtime garantido durante updates
  selector:
    matchLabels:
      app: billing-api
  template:
    metadata:
      labels:
        app: billing-api
    spec:
      automountServiceAccountToken: false # Sem token da API no Pod se o app não chama o kube-apiserver
      topologySpreadConstraints: # Réplicas espalhadas entre zonas: perder uma zona não derruba o serviço
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              app: billing-api
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        fsGroup: 65532
        seccompProfile:
          type: RuntimeDefault

      containers:
        - name: app
          image: ghcr.io/empresa/billing-api:1.2.0@sha256:<digest>
          imagePullPolicy: IfNotPresent

          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop:
                - ALL

          # Resource Limits Obrigatórios: evitam 'Noisy Neighbor' e OOMKilled no nó
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 512Mi

          # Tríade de Probes Granulares
          startupProbe:
            httpGet:
              path: /readyz
              port: 3000
            failureThreshold: 30
            periodSeconds: 2 # Permite até 60s para warmup inicial

          livenessProbe:
            httpGet:
              path: /livez
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10
            timeoutSeconds: 2

          readinessProbe:
            httpGet:
              path: /readyz
              port: 3000
            periodSeconds: 5
            timeoutSeconds: 2

          # Volumes temporários na memória (necessário devido ao readOnlyRootFilesystem)
          volumeMounts:
            - name: tmp-volume
              mountPath: /tmp

      volumes:
        - name: tmp-volume
          emptyDir:
            medium: Memory
            sizeLimit: 64Mi
---
# Drains de nó (upgrade, autoscaler) nunca deixam menos de 2 réplicas no ar
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: billing-api
  namespace: billing-service
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: billing-api
```

Fontes: https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/, https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/ e https://kubernetes.io/docs/tasks/run-application/configure-pdb/ (acesso em 2026-12-07). Em clusters ≥ 1.35, o *in-place pod resize* é estável: `resizePolicy` por contêiner permite ajustar CPU/memória sem recriar o Pod (https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga/, acesso em 2026-12-07).

### 2.3. NetworkPolicy: Princípio de Zero-Trust (Default-Deny)
Por padrão no Kubernetes, todos os Pods conversam livremente com qualquer outro Pod da rede. Em ambiente corporativo CPB, todo namespace inicia com política de bloqueio total de tráfego de entrada e saída:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: billing-service
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

O tráfego de entrada é aberto **exclusivamente** para o namespace do **Gateway** corporativo (Gateway API: `Gateway` + `HTTPRoute`), e a saída é restrita para o DNS do cluster (`kube-dns`) e para os serviços explicitamente autorizados. O `ingress-nginx` da comunidade está aposentado desde março/2026, sem releases nem correções de segurança; não o use em clusters novos e migre as annotations `nginx.ingress.kubernetes.io/*` existentes (https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/, acesso em 2026-12-07).

### 2.4. Admission Policy: Digest Obrigatório no Cluster
O checklist de CI não protege contra `kubectl apply` manual. Imponha no próprio API server com **ValidatingAdmissionPolicy** (CEL nativo, estável desde a v1.30; Kyverno/OPA Gatekeeper se precisar de mutação ou de políticas mais ricas — https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/, acesso em 2026-12-07). A política casa `pods` no grupo core (`""`), e não só `deployments`: Deployments, StatefulSets, DaemonSets, Jobs e CronJobs criam Pods, e uma regra só em `deployments` deixa essas cargas sem checagem. Como o objeto é o Pod, as expressões leem `object.spec` diretamente e checam também `initContainers` e `ephemeralContainers`, com `has()` para os campos opcionais:

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: require-image-digest
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]
  validations:
    - expression: >-
        object.spec.containers.all(c, c.image.contains('@sha256:')) &&
        (!has(object.spec.initContainers) ||
         object.spec.initContainers.all(c, c.image.contains('@sha256:'))) &&
        (!has(object.spec.ephemeralContainers) ||
         object.spec.ephemeralContainers.all(c, c.image.contains('@sha256:')))
      message: "Imagens devem ser fixadas por digest (@sha256:...)."
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: require-image-digest
spec:
  policyName: require-image-digest
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchLabels:
        pod-security.kubernetes.io/enforce: restricted
```

---

## 3. Autoscaling Orientado a Eventos com KEDA

O Horizontal Pod Autoscaler (HPA) nativo do Kubernetes baseia-se prioritariamente em métricas de CPU e Memória, que são reativas e frequentemente lentas para reagir a picos de mensageria.

Para cargas de trabalho que consomem filas (RabbitMQ, SQS, Kafka), adota-se o **KEDA (Kubernetes Event-driven Autoscaling)**:

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: orders-worker-scaler
  namespace: logistics
spec:
  scaleTargetRef:
    name: orders-worker
  minReplicaCount: 1
  maxReplicaCount: 30
  cooldownPeriod: 300
  triggers:
    - type: rabbitmq
      metadata:
        protocol: amqp
        queueName: process-orders-queue
        mode: QueueLength
        value: "50" # Escala 1 réplica adicional para cada 50 mensagens acumuladas
      authenticationRef:
        name: keda-rabbitmq-auth
```

### 3.1. Validação de CRDs de Cluster em Autoscalers e Node Pools Legados
Alterações em CRDs de infraestrutura (como `ComputeClass` ou políticas de scheduling/autoscaling) devem ser validadas previamente em staging/canary verificando explicitamente o comportamento do autoscaler sobre **node pools legados** antes da promoção para produção.

---

## 4. Infraestrutura como Código com OpenTofu / Terraform

### 4.1. Governança de State Backend Remoto
- O arquivo `.tfstate` contém dados sensíveis e segredos em texto puro.
- **NUNCA** comite arquivos de estado no repositório Git.
- O state backend remoto deve possuir criptografia em repouso (AES-256 / KMS) e locking distribuído (no S3, `use_lockfile = true` com escrita condicional nativa — o lock via DynamoDB está depreciado no Terraform e é só alternativa no OpenTofu; mantenha ambos apenas durante a migração; no GCS, lease nativo) para impedir execuções simultâneas concorrentes que corrompam a infraestrutura. Fontes: https://opentofu.org/docs/language/settings/backends/s3/ e https://developer.hashicorp.com/terraform/language/backend/s3 (acesso em 2026-12-07).
- **OpenTofu:** habilite a criptografia client-side do state com o bloco `terraform { encryption { key_provider "aws_kms" ... } }` (https://opentofu.org/docs/language/state/encryption/, acesso em 2026-12-07).

### 4.2. Estrutura Canônica de Módulos DRY

```
terraform/
  modules/
    vpc/
    eks-cluster/
    rds-aurora/
  environments/
    staging/
      main.tf
      variables.tf
      backend.tf
    production/
      main.tf
      variables.tf
      backend.tf
```

### 4.3. Pipeline de CI/CD para IaC
O pipeline de infraestrutura deve executar rigorosamente três estágios:
1. **Linting & Sintaxe:** `tofu fmt -check` e `tflint --recursive`.
2. **Segurança e Conformidade:** `trivy config .` para detectar misconfigurations (ex.: buckets públicos acidentais ou security groups com `0.0.0.0/0`). Fixe a própria ferramenta: action por SHA de commit e imagem/binário por digest ou checksum (no incidente CVE-2026-33634, imagens do Trivy referenciadas por digest não foram afetadas — https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23, acesso em 2026-12-07).
3. **Speculative Plan:** `tofu plan -out=tfplan` executado em PRs, exibindo o diff exato dos recursos que serão criados, modificados ou destruídos.

---

## 5. Checklist de Homologação de Contêineres e Kubernetes

- [ ] A imagem Docker utiliza multi-stage build e base ultra-enxuta (Distroless ou Chainguard)?
- [ ] O processo executa obrigatoriamente como usuário não-root com UID numérico?
- [ ] Foram especificados `requests` e `limits` explícitos de CPU e memória em todos os contêineres?
- [ ] A aplicação possui a tríade de probes configuradas (`startupProbe`, `livenessProbe` e `readinessProbe`)?
- [ ] O contêiner roda com `readOnlyRootFilesystem: true` e `allowPrivilegeEscalation: false`?
- [ ] As políticas de rede (NetworkPolicies) isolam o tráfego em modo zero-trust (default-deny)?
- [ ] As imagens em produção utilizam pinning por digest imutável (`@sha256:...`) sem tags mutáveis (`:latest`)?
- [ ] Alterações em CRDs de cluster foram validadas em staging contra autoscalers de node pools legados?
- [ ] O estado remoto do OpenTofu/Terraform possui criptografia e locking habilitados?
- [ ] Buckets GCS/S3 em IaC definem `uniform_bucket_level_access = true`, `public_access_prevention = "enforced"` (para privados) e zero bindings para `allUsers`/`allAuthenticatedUsers`?
- [ ] Ingress/Load Balancers forçam redirect `HTTP → HTTPS` (zero downgrade) e utilizam certificados com SAN válido para todos os domínios registráveis?
