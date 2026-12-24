FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY internal ./internal
COPY pkg ./pkg
COPY services/auth ./services/auth
RUN CGO_ENABLED=0 go build -trimpath -o /out/auth ./services/auth/cmd/auth
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 app
USER app
COPY --from=build /out/auth /usr/local/bin/auth
EXPOSE 8082
ENTRYPOINT ["auth"]
