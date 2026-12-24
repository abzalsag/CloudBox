# Auth service (phase 2)

Independent HTTP process for register, login, refresh, logout, and profile. Reuses existing auth use cases, repositories, migrations, JWT secret and cryptographic behavior. The database is still shared with the legacy API during migration (not yet database-per-service). No S3 connection is needed.

Run Compose from root with all three configuration files:

```sh
docker compose -f docker-compose.yml -f deployments/compose.gateway.yaml -f deployments/compose.auth.yaml up -d --build
```

The gateway directs /api/v1/auth/* and /api/v1/me to Auth; remaining API routes go to the existing backend. Auth has no published host port in Compose. Existing backend routes stay unchanged for rollback.
