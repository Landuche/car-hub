# CarHub

Catálogo e comparador de carros: ficha técnica completa, preço FIPE mês a mês e opinião de quem tem o carro.
Coloque até 4 versões lado a lado e veja quem ganha em cada número.

**Spring Boot 4 (Java 25) · Angular 22 · PostgreSQL 16 · Docker Compose**

Especificação original em [SPEC.md](SPEC.md).

<!-- Prints: home, ficha, comparativo (claro e escuro), garagem e admin. Salvar em docs/prints/ e referenciar aqui. -->

---

## O que tem

**Catálogo e busca**
- Busca com sugestões enquanto digita (marca, modelo, versão ou ano, ex.: `bmw 323i`), com filtros por carroceria, marca, modelo, combustível e faixa de ano.
- Ordenação por **mais relevantes** (visitas do mês, depois as de sempre, depois o ano), mais vistos, mais novos ou mais antigos. A lista carrega mais conforme a rolagem.
- Home sem nada fixo no código: a vitrine, os atalhos "Experimente" e o comparativo em destaque vêm de `/api/home`, que escolhe pelas visitas. Sem visitas, usa os carros mais novos e um comparativo do mesmo segmento.

**Ficha da versão**
- Ficha técnica completa: desempenho, motor, transmissão, chassi, rodas, dimensões, equipamentos e segurança (Latin NCAP), além do consumo por combustível.
- Versões flex mostram potência, torque e consumo em linhas separadas para gasolina e etanol.
- **Métricas calculadas** no backend, nunca digitadas: peso/potência, peso/torque, potência e torque específicos, cilindrada unitária, autonomia e flanco do pneu. Se faltar um dado de entrada, a métrica fica vazia.
- Galeria por ângulo (frente 3/4, frente, lateral, traseira, interior, motor e outros), com as fotos dos donos que autorizaram.
- Gráfico da FIPE ao longo do tempo, com depreciação.
- Opinião dos donos: nota por critérios (desempenho, economia, conforto etc.) e texto.

**Comparativo**
- Até **4 versões** lado a lado, com URL compartilhável: `/comparar?v=12,34,56`.
- Cada linha pinta as colocações: **verde** para o melhor, **amarelo** para o intermediário e **vermelho** para o pior. Com 4 carros, o último fica sem cor. Empates dividem a cor, e valor ausente não entra no cálculo.
- A direção de cada atributo (maior é melhor, menor é melhor ou neutro) é regra de domínio no backend; o front só pinta.
- Opção "mostrar só diferenças", seções recolhíveis, cabeçalho fixo ao rolar, gráfico FIPE com as linhas juntas e rolagem horizontal no celular.
- "Quem viu este comparativo também comparou": sugestões a partir dos pares mais comparados.
- Bandeja de comparação no rodapé: dá para fechar, e ela reabre ao adicionar um carro ou abrir o comparativo.

**Contas, garagem e perfil**
- Cadastro e login com JWT de curta duração e refresh token em cookie HttpOnly.
- Garagem: os carros que a pessoa tem ou teve, com fotos (uma de capa), descrição e ordem. As fotos podem aparecer na ficha da versão, com crédito.
- Perfil público em `/u/{slug}`, com a garagem e as avaliações.
- Tema claro e escuro, e layout pensado primeiro para o celular.

**Admin** (`/admin`, só para `ADMIN`)
- Cadastro de marca, modelo e versão com a ficha inteira num formulário. Nada é salvo sozinho: as alterações ficam pendentes até **Salvar alterações**.
- Fotos por ângulo: arrastar, trocar e remover. As imagens são normalizadas em JPEG de até 1600 px, sem EXIF, com miniatura.
- **Importação em lote** de até 500 versões por arquivo, em JSON ou CSV, com validação antes de gravar. Detalhes em [docs/importacao.md](docs/importacao.md).
- Painel da FIPE: estado da sincronização e importação de meses antigos.
- Moderação: remover avaliações e esconder fotos de donos.
- Excluir versão. É bloqueado se alguém avaliou a versão ou tem o carro na garagem. Modelo e marca que ficarem vazios saem junto.

---

## Rodando

**Tudo pelo Docker Compose**

```bash
cp .env.example .env      # tudo opcional; ajuste se quiser (veja abaixo)
docker compose up --build
# front: http://localhost:4200  ·  API: http://localhost:8080/api/versions
```

**Desenvolvimento**

```bash
docker compose up -d postgres
cd backend && ./gradlew bootRun --args='--spring.profiles.active=seed'   # o toolchain baixa o JDK 25 sozinho
cd frontend && npm install && npm start                                  # proxy /api -> :8080
```

O perfil `seed` cadastra três versões com ficha completa: BMW 323i 1999 (E46), VW Passat 2.8 V6 1999 (B5) e Honda Civic LXS 1.8 AT 2010.
Os dados ficam nos volumes `pgdata` (banco) e `media` (fotos). `docker compose down -v` apaga tudo.

### Variáveis de ambiente (`.env`)

| Variável | Para quê |
|---|---|
| `DB_PASSWORD` | Senha do Postgres. |
| `SPRING_PROFILES_ACTIVE` | `seed` cadastra os carros de exemplo. |
| `JWT_SECRET` | Opcional. Segredo dos logins (32+ caracteres). Vazio, o backend gera uma chave na primeira subida e guarda no banco, então os logins sobrevivem a reinícios. |
| `ADMIN_EMAIL` | A conta com esse e-mail vira `ADMIN` ao subir o backend. |
| `ADMIN_PASSWORD` | Opcional: cria a conta admin direto, se ela ainda não existir. |
| `FIPE_TOKEN` | Opcional: token gratuito do fipe.online, que aumenta a cota diária. |
| `FIPE_ENABLED` | `false` desliga as chamadas à API FIPE; as telas mostram o que já está no banco. |

**Virar admin:** cadastre-se em `/cadastro` com o e-mail de `ADMIN_EMAIL` e reinicie o backend, ou defina `ADMIN_PASSWORD` para a conta ser criada na subida.

### Preço FIPE

Versões com código FIPE são sincronizadas com a API [Parallelum v2](https://deividfortuna.github.io/fipe/v2) em três momentos: ao subir o servidor, logo depois de salvar no admin e todo dia às 6h (`FIPE_CRON`).
**As telas nunca chamam a API**, só leem o banco. A API gratuita devolve apenas os últimos 3 meses, então o histórico é guardado aqui e cresce mês a mês. Meses antigos podem entrar por arquivo na aba **FIPE** do admin.

---

## Arquitetura e decisões

```
backend/src/main/java/dev/carhub/
  catalog   marcas, modelos, versões, ficha, busca e métricas
  compare   comparativo e a regra de colocação (Marker)
  fipe      cliente da API, sincronização agendada e histórico
  views     contador de visitas (fichas e pares comparados)
  home      vitrine, atalhos e destaque da home
  review    avaliações por critério
  garage    garagem e fotos dos donos
  user      perfil
  auth      cadastro, login, JWT e refresh
  admin     escrita do catálogo, importação e moderação
  shared    imagens (ImageStorage), erros (problem+json) e utilidades
frontend/src/app/
  core      APIs, autenticação, tema e estado do comparativo
  features  uma pasta por tela (search, version, compare, garage, admin…)
  shared    componentes de UI e rótulos
```

- **Pacotes por funcionalidade**, não por camada. Cada área tem seu controller, serviço e acesso a dados. JPA é usado no catálogo; consultas de leitura e agregação usam `JdbcClient` com SQL direto.
- **Regras de domínio no backend.** As métricas calculadas e a marcação melhor/intermediário/pior são testadas em unidade, e a API entrega o comparativo já marcado.
- **FIPE desacoplada da navegação.** A sincronização roda em segundo plano com timeout, nova tentativa só em 429/5xx e respeito à cota diária. Uma falha da FIPE nunca derruba a aplicação nem deixa uma tela lenta.
- **Contador de visitas interno e anônimo.** Não grava IP nem identifica pessoas. A repetição no mesmo dia é descartada por um hash (IP + navegador + página) guardado só em memória e zerado todo dia. Robôs e admins não contam. O total de sempre e o do mês ficam na própria versão, com o do mês recalculado a cada hora, e alimentam a ordenação "mais relevantes", a home e os comparativos relacionados.
- **Imagens atrás de `ImageStorage`.** Hoje ficam em disco, num volume Docker, e dá para trocar por S3/MinIO sem mexer no domínio. Toda foto é reprocessada (sem EXIF, ≤1600 px) e ganha uma miniatura de 640 px, servida via `srcset` para não serrilhar nos cards.
- **Arquivos só somem depois do commit.** Trocar ou apagar uma foto remove o arquivo antigo apenas se a transação confirmar; se ela falhar, o arquivo novo é que é apagado.
- **Erros em `application/problem+json`**, com os erros de validação por campo, que o formulário do admin mostra no lugar certo.
- **Migrations com Flyway.** O banco evolui só por migration versionada.
- **Front com Angular moderno:** componentes standalone, signals, `httpResource`, novo control flow (`@if`/`@for`), Tailwind e OnPush em tudo.
- **Dados próprios.** Nenhum dado, texto ou imagem é copiado de outros catálogos. As fichas vêm de fontes oficiais (fabricante, Inmetro, Latin NCAP) e as fotos, de quem tem direito sobre elas ou de licenças livres.

---

## Testes

```bash
cd backend && ./gradlew test               # unidade + integração com Testcontainers (precisa de Docker)
cd frontend && npx ng test --watch=false   # Vitest
```

No backend, os testes de integração sobem um Postgres real e cobrem as APIs ponta a ponta: catálogo, comparativo, FIPE (com a API simulada), contas, garagem, avaliações, admin, importação e visitas.
No front, os testes cobrem a tela de comparativo, o formulário da ficha, os formatos de importação e o destaque da home.
