# Glossário Vivo de Linguagem Ubíqua (DDD)

Este glossário versiona os termos canônicos de negócio do repositório para alinhar engenharia, produto e agentes de código, eliminando ambiguidades em modelagem, queries, migrations e APIs.

| Termo | Definição Canônica | NÃO confundir com | Entidade / Tabela | Bounded Context |
| :--- | :--- | :--- | :--- | :--- |
| **Organização** *(exemplo)* | Locatário raiz (tenant) que detém faturamento, isolamento de dados e políticas globais. | Estabelecimento, Conta de Usuário | `app.organizations` | `tenancy` |
| **Estabelecimento** *(exemplo)* | Unidade operacional ou filial vinculada a uma Organização. | Organização | `app.establishments` | `tenancy` |
| **Conta** *(exemplo)* | Credencial autenticável de pessoa física ou serviço vinculada a um ou mais papéis. | Organização, Cliente | `app.accounts` | `auth` |
