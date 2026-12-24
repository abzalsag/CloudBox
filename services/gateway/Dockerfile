FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
COPY services/gateway ./services/gateway
RUN CGO_ENABLED=0 go build -trimpath -o /out/gateway ./services/gateway/cmd/gateway
FROM alpine:3.20
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 app
USER app
COPY --from=build /out/gateway /usr/local/bin/gateway
EXPOSE 8081
ENTRYPOINT ["gateway"]
