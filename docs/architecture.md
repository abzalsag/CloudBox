# CloudBox: incremental service architecture

## Phase 1 — Gateway (implemented)

```text
Client -> gateway :8081 -> existing CloudBox API :8080
                               |-> PostgreSQL
                               |-> SeaweedFS (S3)
```

The original API, database, migrations, frontend and Compose file remain unchanged. The gateway forwards existing /api/v1 routes and has its own /health liveness endpoint; it does not implement authentication itself. The backend remains responsible for authorizing every request. The gateway uses only the standard Go library. Configure its target through CLOUDBOX_UPSTREAM and bind address through GATEWAY_ADDR.

Local run while original API is running:

```sh
go run ./services/gateway/cmd/gateway
curl http://127.0.0.1:8081/health
go test ./services/gateway/...
```

Optional Compose override (run from root; original deployment defaults are unchanged):

```sh
docker compose -f docker-compose.yml -f deployments/compose.gateway.yaml up -d --build gateway
```

Default gateway host binding is loopback. The original API remains accessible as configured; gateway is not yet a production security perimeter.

## Future steps (not implemented)

1. Extract Auth with identity-owned tables and scoped token verification; preserve API routes.
2. Keep storage operations and quota consistency together. Move metadata ownership only after replacing cross-domain transactions with a tested design.
3. Add documents and version comparison; use authenticated storage access.
4. Add Python OCR/analysis worker and durable, idempotent NATS JetStream jobs.
5. Define versioned Protobuf contracts as boundaries materialize and add tracing, load tests and readiness checks.

No new database or broker is started by phase 1. Do not rename existing tables or rewrite migration history during service extraction.

## Phase 2 — Auth process (implemented)

Optional `deployments/compose.auth.yaml` starts an independent Auth HTTP process and adds AUTH_UPSTREAM routing in Gateway. Auth uses the existing shared PostgreSQL schema and JWT signing configuration; the legacy API remains intact. This is an incremental process split, not complete independent database ownership. Auth routes are tested without a DB; real login and refresh against the live database still require a deployment smoke test.
