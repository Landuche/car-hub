# Especificação — catálogo e comparador de carros

> Nome provisório: **CarrosHub** (troque à vontade).
> Inspirado no Carros na Web: ficha técnica, comparativo, preço FIPE e avaliações, com interface atual e responsiva.
> **Não copiar** dados, textos ou imagens do Carros na Web. Toda ficha é cadastrada por nós (seed ou tela de admin) e toda foto é enviada por quem tem direito sobre ela.

---

## 1. Stack

| Camada | Escolha |
|---|---|
| Backend | Java 25, Spring Boot 4, Spring Web, Spring Data JPA, Spring Security (JWT + refresh token), Bean Validation |
| Banco | PostgreSQL 16 + Flyway |
| Frontend | Angular (versão atual, componentes standalone, signals, novo control flow `@if/@for`), Tailwind CSS, Angular CDK, Chart.js via `ng2-charts` |
| Testes | JUnit 5, Mockito, Testcontainers (Postgres), testes de componente no Angular para a tela de comparação |
| Infra local | Docker Compose: `postgres`, `backend`, `frontend` |
| Imagens | Armazenadas em disco (volume Docker) atrás de uma interface `ImageStorage`, para trocar por S3/MinIO depois sem mexer no domínio |

Organização do backend por funcionalidade (como no Claudinho): `catalog`, `fipe`, `comparison`, `review`, `user`, `garage`, `auth`, `admin`, `shared`.

---

## 2. Modelo de domínio

### 2.1 Catálogo
- **Brand** (marca): nome, slug, país (opcional).
- **Model** (modelo): marca, nome, slug, carroceria (sedã, hatch, SUV, perua, cupê, conversível, picape).
- **Version** (versão = o que se compara): modelo, ano-modelo, nome da versão (ex.: `323i 2.5`), propulsão (combustão, híbrido, elétrico), combustível (gasolina, etanol, flex, diesel, elétrico), **código FIPE** (opcional), procedência (nacional/importado), geração/série (ex.: E46), foto principal (opcional).
- **TechnicalSheet** (ficha técnica, 1:1 com Version). Todos os campos opcionais (nem toda versão tem tudo):
  - **Desempenho:** velocidade máxima (km/h), 0–100 km/h (s).
  - **Motor:** instalação (dianteiro/central/traseiro), disposição (longitudinal/transversal), código do motor, cilindros (número + arranjo: em linha, V, boxer), cilindrada (cm³), diâmetro × curso (mm), razão de compressão, válvulas por cilindro, comando (único/duplo no cabeçote), acionamento (correia/corrente), aspiração (natural/turbo/compressor), alimentação, potência máxima (cv) + rpm, torque máximo (kgfm) + rpm, rotação máxima (rpm).
  - **Transmissão:** câmbio (manual, automático, CVT, automatizado), marchas, tração (dianteira, traseira, integral).
  - **Suspensão, freios e direção:** suspensão dianteira/traseira, freios dianteiros/traseiros, direção (mecânica, hidráulica, elétrica).
  - **Rodas e pneus:** pneus dianteiros/traseiros (ex.: `205/55 R16`).
  - **Dimensões e peso:** comprimento, largura, altura, entre-eixos, bitolas (mm), peso (kg), porta-malas (l), tanque (l), carga útil (kg), lugares, portas.
  - **Consumo:** urbano e rodoviário (km/l), com combustível de referência (gasolina/etanol).

### 2.2 Métricas calculadas (regra de domínio, com teste unitário)
Calculadas no backend a partir da ficha, nunca digitadas:
- Peso/potência (kg/cv), Peso/torque (kg/kgfm)
- Potência específica (cv/l), Torque específico (kgfm/l)
- Cilindrada unitária (cm³) = cilindrada / cilindros
- Autonomia urbana e rodoviária (km) = tanque × consumo
- Flanco do pneu (mm) = largura × perfil / 100 (a partir de `205/55 R16`)

Se faltar qualquer dado de entrada, a métrica volta `null` (sem erro).

### 2.3 FIPE
- **FipePrice:** versão, mês de referência (ano-mês), valor (centavos). Único por (versão, mês).
- Depreciação: variação percentual entre meses e acumulada desde o primeiro registro.

### 2.4 Usuários, garagem e avaliações
- **User:** nome, e-mail (único), senha (hash), papel (`USER` ou `ADMIN`), foto de perfil, bio curta, criado em.
- **GarageCar** (carro na garagem do usuário): usuário, versão (do catálogo), apelido (opcional), descrição, fotos (várias, uma marcada como capa), ordem de exibição.
- **Review** (avaliação): usuário, versão, nota de 0 a 10, texto, “tenho/tive este carro” (bool), criado em. **Uma avaliação por usuário por versão** (editável).
- Nota média e número de avaliações aparecem na ficha e no comparativo.

---

## 3. Integração FIPE

API: Parallelum v2 — base `https://fipe.parallelum.com.br/api/v2`.
- `GET /references` — meses de referência.
- `GET /cars/brands`, `/cars/brands/{brandId}/models`, `/cars/brands/{brandId}/models/{modelId}/years`, `.../years/{yearId}` — navegação e preço.
- Consulta por código FIPE: `GET /cars/{codigoFipe}/years/{yearId}` (aceita `?reference=` para escolher o mês).
- Limites: ~500 requisições/dia sem token, ~1.000/dia com token gratuito (`X-Subscription-Token`). Token via variável de ambiente `FIPE_TOKEN` (opcional).

> **Validar antes de implementar:** o caminho por código FIPE e se `?reference=` funciona no plano gratuito para meses passados (a documentação cita histórico como recurso pago). Se não funcionar, o histórico passa a ser construído pelo próprio job mês a mês a partir do primeiro cadastro.

Regras:
- **Nunca consultar a FIPE na requisição do usuário.** Telas leem do nosso banco.
- Ao vincular um código FIPE a uma versão (admin), busca o preço atual e, se possível, os últimos 12 meses.
- Job agendado mensal (`@Scheduled`, cron configurável) atualiza o mês corrente de todas as versões com código FIPE, respeitando o limite diário (processa em lotes e retoma no dia seguinte se necessário).
- Admin pode forçar atualização de uma versão.
- Cliente HTTP com timeout, retry só em 429/5xx, e falha da FIPE nunca derruba a aplicação.

---

## 4. Telas (Angular)

Todas responsivas (celular primeiro). Visual limpo, moderno, modo escuro opcional.

1. **Início / busca** — busca por texto (marca, modelo, versão) com sugestões; filtros por marca, carroceria, faixa de ano e combustível; cards com foto, nome, ano, preço FIPE atual e nota média.
2. **Ficha da versão** — cabeçalho (foto, nome, ano, preço FIPE, depreciação acumulada, nota média); seções recolhíveis da ficha técnica; métricas calculadas destacadas; **gráfico de linha da FIPE**; avaliações (lista + formulário se logado); botão “Adicionar ao comparativo” e “Tenho esse carro” (adiciona à garagem).
3. **Comparativo** (a estrela do projeto)
   - Até **3 versões** lado a lado, escolhidas por marca → modelo → ano → versão (selects encadeados) ou a partir da ficha.
   - **URL compartilhável:** `/comparar?v=12,34,56`.
   - Cada linha marca **melhor / intermediário / pior** por cor (ver 5.1).
   - Nome e foto dos carros **fixos no topo** ao rolar.
   - Toggle **“mostrar só diferenças”**.
   - Seções recolhíveis (Preço, Desempenho, Motor, Transmissão, Consumo, Dimensões, Avaliações).
   - **Gráfico FIPE com as 3 linhas juntas.**
   - No celular: rolagem horizontal com a coluna de atributos fixa.
4. **Perfil público** — `/u/{slug}`: foto, bio, garagem (cards dos carros com foto de capa e descrição) e avaliações escritas.
5. **Minha conta** — editar perfil (foto, bio), gerenciar garagem (adicionar carro do catálogo, fotos com upload múltiplo e escolha de capa, descrição, ordem).
6. **Login / cadastro**.
7. **Admin** (só `ADMIN`) — CRUD de marcas, modelos e versões com a ficha técnica (formulário reativo grande, agrupado por seção, com validação); vincular/atualizar código FIPE; remover avaliações.

---

## 5. Regras de negócio

### 5.1 Melhor / intermediário / pior
Cada atributo comparável tem metadado de **direção**: `HIGHER_IS_BETTER` (potência, torque, porta-malas, autonomia, nota), `LOWER_IS_BETTER` (0–100, peso/potência, consumo… **atenção:** consumo em km/l é *maior melhor*), ou `NEUTRAL` (código do motor, câmbio, tração — sem cor).
- Com 2 carros: melhor e pior. Com 3: melhor, intermediário, pior. Empates recebem a mesma marcação.
- Valor ausente não recebe cor e não entra no cálculo.
- O backend devolve o comparativo já com essas marcações (regra testada no domínio), o front só pinta.

### 5.2 Outras
- Avaliação: só usuário logado; uma por versão; nota inteira de 0 a 10; texto de 20 a 2.000 caracteres.
- Upload: JPEG/PNG/WebP, até 5 MB por imagem, até 10 fotos por carro na garagem; redimensionar para no máximo 1600 px no maior lado e gerar miniatura.
- Exclusão de versão com avaliações ou carros em garagens: bloqueada (só admin pode “arquivar”).

---

## 6. API REST (resumo)

Públicas:
- `GET /api/versions?q=&brand=&body=&yearFrom=&yearTo=&fuel=&page=&size=`
- `GET /api/versions/{id}` (ficha + métricas + FIPE atual + nota média)
- `GET /api/versions/{id}/fipe-history`
- `GET /api/compare?ids=12,34,56` (até 3; retorna linhas já marcadas)
- `GET /api/brands`, `GET /api/brands/{id}/models`, `GET /api/models/{id}/versions`
- `GET /api/versions/{id}/reviews?page=`
- `GET /api/users/{slug}` (perfil público + garagem)

Autenticadas:
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`
- `PUT /api/me`, `POST /api/me/photo`
- `GET/POST/PUT/DELETE /api/me/garage`, `POST /api/me/garage/{id}/photos`
- `PUT /api/versions/{id}/review`, `DELETE /api/versions/{id}/review`

Admin:
- CRUD `/api/admin/brands`, `/api/admin/models`, `/api/admin/versions`
- `POST /api/admin/versions/{id}/fipe` (vincular código e buscar preço), `POST /api/admin/fipe/refresh`
- `DELETE /api/admin/reviews/{id}`

Erros no formato `application/problem+json`. Paginação padrão do Spring.

---

## 7. Seed

Migration/perfil `seed` que cria:
- Usuário admin (credenciais via variáveis de ambiente).
- Ficha completa destas três versões (dados reais do dono):
  - BMW 323i 2.5 — 1999 (E46, 6 em linha, tração traseira, automático)
  - Volkswagen Passat 2.8 V6 — 1999 (B5, manual 5 marchas)
  - Honda Civic LXS 1.8 AT — 2010 (8ª geração, flex)
- Espaço para mais ~10 versões cadastradas depois pelo admin.

> Os valores da ficha do seed são preenchidos pelo dono do projeto a partir de fontes próprias (manual do proprietário, fabricante, conhecimento dos carros), **não** copiados do Carros na Web.

---

## 8. Ordem de implementação (marcos)

Cada marco termina com testes passando, app subindo pelo Compose e commit.

1. **Base** — projeto Spring + Angular + Compose; Flyway com o catálogo (marca, modelo, versão, ficha); seed dos 3 carros; `GET` de versões e ficha; tela de busca e ficha (sem FIPE).
2. **Métricas e comparativo** — métricas calculadas; regra melhor/intermediário/pior; endpoint `/compare`; tela de comparativo completa (topo fixo, só diferenças, URL compartilhável, mobile).
3. **FIPE** — cliente HTTP, vinculação por código, job mensal, histórico, gráficos na ficha e no comparativo.
4. **Contas** — cadastro, login, JWT + refresh, papéis, guard de rotas no Angular.
5. **Garagem e perfil** — perfil público, upload de fotos, gerenciar garagem.
6. **Avaliações** — criar/editar/remover, média na ficha e no comparativo.
7. **Admin** — CRUD com formulário da ficha, vincular FIPE, moderação.
8. **Acabamento** — README em pt-BR (como rodar, decisões, prints), responsividade revisada, estados de vazio/erro/carregando.

---

## 9. Fora do escopo (por enquanto)

Vendas mensais, IPVA, preço de revisões, índice de roubo, concessionárias, notícias, opinião estruturada por critérios, comentários em avaliações, login social, deploy em nuvem.

---

## 10. Critérios de pronto

- Comparar os 3 carros do seed pela URL `/comparar?v=…` mostra todas as linhas com cores corretas, métricas calculadas e gráfico FIPE.
- Um usuário novo consegue se cadastrar, montar a garagem com foto e avaliar uma versão; o perfil público mostra tudo.
- Funciona bem em tela de celular.
- `./gradlew test` e os testes do Angular passam; o README explica como rodar do zero com Docker Compose.
