# CarHub

Catálogo e comparador de carros: ficha técnica, comparativo lado a lado, preço FIPE e garagens dos usuários.
Spring Boot 4 (Java 25) + Angular 22 + PostgreSQL 16. Especificação completa em [SPEC.md](SPEC.md).

> README completo (decisões, prints) chega no marco 8.

## Rodando

**Tudo pelo Docker Compose**

```bash
docker compose up --build
# front: http://localhost:4200  ·  API: http://localhost:8080/api/versions
```

**Desenvolvimento**

```bash
docker compose up -d postgres
cd backend && ./gradlew bootRun --args='--spring.profiles.active=seed'   # o toolchain baixa o JDK 25 sozinho
cd frontend && npm install && npm start                                  # proxy /api -> :8080
```

**Contas e admin**

Crie sua conta em `/cadastro`, coloque o mesmo e-mail em `ADMIN_EMAIL` no `.env` (veja `.env.example`)
e reinicie o backend: a conta vira ADMIN e o `/admin` libera. Defina também `JWT_SECRET`, senão os logins
caem a cada reinício. Os dados cadastrados ficam no volume `pgdata`:
`docker compose down -v` apaga tudo.

**Preço FIPE**

Versões com código FIPE são sincronizadas com a API [Parallelum v2](https://deividfortuna.github.io/fipe/v2):
ao subir o servidor, logo depois de salvar no admin e todo dia às 6h (`FIPE_CRON`). As telas nunca chamam
a API, só leem o banco. A API gratuita devolve só os últimos 3 meses, então o histórico é guardado aqui
e cresce mês a mês. Meses antigos podem entrar por arquivo na aba **FIPE** do admin.
`FIPE_TOKEN` (gratuito, em fipe.online) aumenta a cota diária e `FIPE_ENABLED=false` desliga as chamadas.

**Testes**

```bash
cd backend && ./gradlew test     # os testes de integração usam Testcontainers (precisa de Docker)
cd frontend && npx ng test --watch=false
```
