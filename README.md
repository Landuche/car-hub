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

**Admin do catálogo** (provisório, até as contas)

Defina `ADMIN_TOKEN` no `.env` (veja `.env.example`), suba o compose e abra `/admin`.
Sem `ADMIN_TOKEN`, o admin fica fechado. Os dados cadastrados ficam no volume `pgdata`:
`docker compose down -v` apaga tudo.

**Testes**

```bash
cd backend && ./gradlew test     # os testes de integração usam Testcontainers (precisa de Docker)
cd frontend && npx ng test --watch=false
```
