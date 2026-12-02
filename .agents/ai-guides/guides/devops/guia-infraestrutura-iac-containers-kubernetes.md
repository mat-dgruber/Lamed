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

### 1.2. Dockerfile Canônico Corporativo (Exemplo Poliglota Node.js/TypeScript)

```dockerfile
# syntax=docker/dockerfile:1.6

# ==========================================
# Etapa 1: Builder (Compilação e Resolução)
# ==========================================
FROM node:22-alpine AS builder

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
FROM gcr.io/distroless/nodejs22-debian12:nonroot AS production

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
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        fsGroup: 65532
        seccompProfile:
          type: RuntimeDefault

      containers:
        - name: app
          image: ghcr.io/empresa/billing-api:sha-11bd719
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
```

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

O tráfego de entrada é aberto **exclusivamente** para o Ingress Controller corporativo, e a saída é restrita para o DNS do cluster (`kube-dns`) e para os serviços explicitamente autorizados.

---

## 3. Autoscaling Orientado a Eventos com KEDA

O Horizontal Pod Autoscaler (HPA) nativo do Kubernetes baseia-se prioritariamente em métricas de CPU e Memória, que são reativas e frequentemente lentas para reagir a picos de mensageria.

Para cargas de trabalho que consom filas (RabbitMQ, SQS, Kafka), adota-se o **KEDA (Kubernetes Event-driven Autoscaling)**:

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

---

## 4. Infraestrutura como Código com OpenTofu / Terraform

### 4.1. Governança de State Backend Remoto
- O arquivo `.tfstate` contém dados sensíveis e segredos em texto puro.
- **NUNCA** comite arquivos de estado no repositório Git.
- O state backend remoto deve possuir criptografia em repouso (AES-256 / KMS) e locking distribuído (DynamoDB no caso de S3, ou lease nativo no GCS) para impedir execuções simultâneas concorrentes que corrompam a infraestrutura.

### 4.2. Estrutura Canônica de Módulos DRY

```
terraform/
├── modules/
│   ├── vpc/
│   ├── eks-cluster/
│   └── rds-aurora/
└── environments/
    ├── staging/
    │   ├── main.tf
    │   ├── variables.tf
    │   └── backend.tf
    └── production/
        ├── main.tf
        ├── variables.tf
        └── backend.tf
```

### 4.3. Pipeline de CI/CD para IaC
O pipeline de infraestrutura deve executar rigorosamente três estágios:
1. **Linting & Sintaxe:** `tofu fmt -check` e `tflint --recursive`.
2. **Segurança e Conformidade:** `trivy config .` para detectar misconfigurations (ex.: buckets públicos acidentais ou security groups com `0.0.0.0/0`).
3. **Speculative Plan:** `tofu plan -out=tfplan` executado em PRs, exibindo o diff exato dos recursos que serão criados, modificados ou destruídos.

---

## 5. Checklist de Homologação de Contêineres e Kubernetes

- [ ] A imagem Docker utiliza multi-stage build e base ultra-enxuta (Distroless ou Chainguard)?
- [ ] O processo executa obrigatoriamente como usuário não-root com UID numérico?
- [ ] Foram especificados `requests` e `limits` explícitos de CPU e memória em todos os contêineres?
- [ ] A aplicação possui a tríade de probes configuradas (`startupProbe`, `livenessProbe` e `readinessProbe`)?
- [ ] O contêiner roda com `readOnlyRootFilesystem: true` e `allowPrivilegeEscalation: false`?
- [ ] As políticas de rede (NetworkPolicies) isolam o tráfego em modo zero-trust (default-deny)?
- [ ] O estado remoto do OpenTofu/Terraform possui criptografia e locking habilitados?
