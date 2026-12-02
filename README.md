# CarHub

![Spring Boot 4](https://img.shields.io/badge/Spring%20Boot-4-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Java 25](https://img.shields.io/badge/Java-25-ED8B00?style=flat-square&logo=openjdk&logoColor=white)
![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&logo=angular&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

Catálogo e comparador de carros: ficha técnica completa, preço FIPE mês a mês e opinião do dono.

**Spring Boot 4 (Java 25) · Angular 22 · PostgreSQL 16 · Docker Compose**

Uso sites de ficha técnica há mais de 10 anos, principalmente para comparar versões. As informações costumam ser boas, mas comparar é trabalhoso e o visual parou no tempo. O CarHub é o site que eu queria usar.

Especificação original em [SPEC.md](SPEC.md).



| Home | Ficha técnica | Comparativo |
|---|---|---|
| ![Home do CarHub](docs/prints/index.JPG) | ![Ficha da versão](docs/prints/pagina_veiculo.JPG) | ![Comparativo](docs/prints/comparativo.JPG) |

## Destaques técnicos

- **Arquivos consistentes com o banco:** fotos antigas só são apagadas depois do commit, se a transação falhar, quem sai é o arquivo novo.
- **FIPE isolada da navegação:** sincronização agendada em segundo plano, retry só em 429/5xx e respeito à cota diária. As telas só leem o banco.
- **Regras de domínio no backend:** métricas calculadas e a colocação melhor/intermediário/pior têm testes unitários, o front só exibe.
- **Testes de integração com Postgres via Testcontainers** cobrindo catálogo, comparativo, FIPE, contas, garagem, avaliações, admin, importação e visitas.

Detalhes em [Arquitetura e decisões](#arquitetura-e-decisões).

---

## Funcionalidades

**Catálogo e busca**
- Busca com sugestões enquanto digita (marca, modelo, versão ou ano, ex.: `bmw 323i`), com filtros por carroceria, marca, modelo, combustível e faixa de ano.
- Ordenação por **mais relevantes**, mais vistos, mais novos ou mais antigos, com infinite scroll.
- Home sem nada fixo no código: a vitrine, os atalhos "Experimente" e o comparativo em destaque vêm de `/api/home`, que escolhe pelas visitas. Sem visitas, usa os carros mais novos e um comparativo do mesmo segmento.

**Ficha da versão**
- Ficha técnica completa: desempenho, motor, transmissão, chassi, rodas, dimensões, equipamentos e segurança (Latin NCAP), além do consumo por combustível.
- Versões flex mostram potência, torque e consumo em linhas separadas para gasolina e etanol.
- **Métricas calculadas** no backend, nunca digitadas: peso/potência, peso/torque, potência e torque específicos, cilindrada unitária, autonomia e flanco do pneu. Se faltar um dado de entrada, a métrica fica vazia.
- Galeria por ângulo, com as fotos dos donos que autorizaram.
- Gráfico da FIPE ao longo do tempo, com depreciação.
- Opinião dos donos: nota por critérios e texto.

**Comparativo**
- Até **4 versões** lado a lado, com URL compartilhável.
- Cada linha pinta as colocações: **verde** para o melhor, **amarelo** para o intermediário e **vermelho** para o pior. Com 4 carros, o último fica sem cor. Empates dividem a cor, e valor ausente não entra no cálculo.
- A direção de cada atributo (maior é melhor, menor é melhor ou neutro) é regra de domínio no backend, o front só exibe.
- Opção "mostrar só diferenças", seções recolhíveis, cabeçalho fixo ao rolar, gráfico FIPE com as linhas juntas e rolagem horizontal no celular.
- Sugestões a partir dos pares mais comparados.
- Bandeja de comparação no rodapé: dá para fechar, e ela reabre ao adicionar um carro ou abrir o comparativo.

**Contas, garagem e perfil**
- Cadastro e login com JWT de curta duração e refresh token em cookie HttpOnly.
- Garagem: os carros que a pessoa tem ou teve, com fotos, descrição e ordem. As fotos podem aparecer na ficha da versão, com crédito.
- Perfil público em `/u/{slug}`, com a garagem e as avaliações.
- Tema claro e escuro, e layout pensado para mobile.

**Admin** 
- Cadastro de marca, modelo e versão com a ficha inteira num formulário. Nada é salvo sozinho, as alterações ficam pendentes até **Salvar alterações**.
- Fotos por ângulo: arrastar, trocar e remover. As imagens são normalizadas em JPEG de até 1600 px, sem EXIF, com miniatura.
- **Importação em lote** de até 500 versões por arquivo, em JSON ou CSV, com validação antes de gravar. Detalhes em [docs/importacao.md](docs/importacao.md).
- Painel da FIPE: estado da sincronização e importação de meses antigos.
- Moderação: remover avaliações e esconder fotos de donos.
- Excluir versão. É bloqueado se alguém avaliou a versão ou tem o carro na garagem. Modelo e marca que ficarem vazios saem junto.

---

## Rodando

**Via Docker Compose**

```bash
cp .env.example .env      # funciona com os valores padrão, defina ADMIN_EMAIL para acessar o /admin
docker compose up --build
# front: http://localhost:4200  ·  API: http://localhost:8080/api/versions
```

O perfil `seed` cadastra três versões com ficha completa: BMW 323i 1999 (E46), VW Passat 2.8 V6 1999 (B5) e Honda Civic LXS 1.8 AT 2010 (minha garagem durante o periodo de desenvolvimento do projeto).
Os dados ficam nos volumes `pgdata` (banco), `media` (fotos) e `keys` (chave dos logins). `docker compose down -v` apaga tudo.
As portas da API (8080) e do banco (5432) ficam abertas para facilitar o desenvolvimento. Em produção, apenas o front (4200): ele repassa `/api` para o backend.

### Variáveis de ambiente (`.env`)

| Variável | Para quê |
|---|---|
| `DB_PASSWORD` | Senha do Postgres. |
| `SPRING_PROFILES_ACTIVE` | `seed` cadastra os carros de exemplo. |
| `JWT_SECRET` | Opcional. Segredo dos logins (32+ caracteres). Vazio, o backend gera uma chave na primeira subida e guarda num arquivo próprio (volume `keys`), fora do banco e dos backups dele. |
| `ADMIN_EMAIL` | A conta com esse e-mail vira `ADMIN` ao subir o backend. |
| `ADMIN_PASSWORD` | Opcional: cria a conta admin direto, se ela ainda não existir. |
| `FIPE_TOKEN` | Opcional: token gratuito do fipe.online, que aumenta a cota diária. |
| `FIPE_ENABLED` | `false` desliga as chamadas à API FIPE, as telas mostram o que já está no banco. |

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

- **Pacotes por funcionalidade**, não por camada. Cada área tem seu controller, serviço e acesso a dados. JPA é usado no catálogo, consultas de leitura e agregação usam `JdbcClient` com SQL direto.
- **Regras de domínio no backend.** As métricas calculadas e a marcação melhor/intermediário/pior têm testes unitários, e a API entrega o comparativo já marcado.
- **FIPE desacoplada da navegação.** A sincronização roda em segundo plano com timeout, retry só em 429/5xx e respeito à cota diária. Uma falha da FIPE nunca derruba a aplicação nem deixa uma tela lenta.
- **Contador de visitas interno e anônimo.** Não grava IP nem identifica pessoas. A repetição no mesmo dia é descartada por um hash (IP + navegador + página) guardado só em memória e zerado todo dia. Robôs e admins não contam. O total de sempre e o do mês ficam na própria versão, com o do mês recalculado a cada hora, e alimentam a ordenação "mais relevantes", a home e os comparativos relacionados.
- **Imagens atrás de `ImageStorage`.** Hoje ficam em disco, num volume Docker, e dá para trocar por S3/MinIO sem mexer no domínio. Toda foto é reprocessada (sem EXIF, ≤1600 px) e ganha uma miniatura de 640 px, servida via `srcset` para não serrilhar nos cards.
- **Arquivos só somem depois do commit.** Trocar ou apagar uma foto remove o arquivo antigo apenas se a transação confirmar, se ela falhar, o arquivo novo é que é apagado.
- **Erros em `application/problem+json`**, com os erros de validação por campo, que o formulário do admin mostra no lugar certo.
- **Migrations com Flyway.** O banco evolui só por migration versionada.
- **Front com Angular moderno:** componentes standalone, signals, `httpResource`, novo control flow (`@if`/`@for`), Tailwind e OnPush em tudo.
- **Dados próprios.** Nenhum dado, texto ou imagem é copiado de outros catálogos. As fichas vêm de fontes oficiais (fabricante, Inmetro, Latin NCAP) e as fotos, de quem tem direito sobre elas ou de licenças livres.

---

## Testes

```bash
cd backend && ./gradlew test               # unitários + integração com Testcontainers (precisa de Docker)
cd frontend && npx ng test --watch=false   # Vitest
```

No backend, os testes de integração sobem um Postgres real e cobrem as APIs ponta a ponta: catálogo, comparativo, FIPE (com a API simulada), contas, garagem, avaliações, admin, importação e visitas.
No front, os testes cobrem a tela de comparativo, o formulário da ficha, os formatos de importação e o destaque da home.

---

## Uso de IA

O código foi escrito com auxílio do Claude Code, a partir da especificação em [SPEC.md](SPEC.md). O processo foi este:

1. **Spec:** escrevi a especificação com o escopo, as regras e as telas.
2. **Base:** o Claude Code implementou a base seguindo a spec, em marcos (catálogo, comparativo, admin, fotos, importação).
3. **Revisão:** revisei o código e as telas e fiz as correções e ajustes necessários. Enquanto procurava erros, fui encontrando oportunidades de novas features, que voltavam para o ciclo.
4. **Revisão final:** depois da minha revisão, pedi ao Claude Code uma nova revisão completa do projeto.