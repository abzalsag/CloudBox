# AI worker (planned)

Separate Python worker for OCR and analysis. Use scoped document access and asynchronous job status. NATS JetStream is proposed for durable jobs; configure retries, idempotency and per-workspace authorization before sending documents. No AI worker is deployed yet.
