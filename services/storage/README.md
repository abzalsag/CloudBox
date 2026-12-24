# Storage service (planned extraction)

Existing file, folder, and trash use cases in `internal/usecase` currently handle file metadata, quota transactions, S3 and deletion. Keep them together until a migration plan preserves quotas and prevents unauthorized access. This directory is a documented boundary, not a deployed service.
