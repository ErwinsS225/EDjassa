FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY go.mod ./
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /babisource-api ./cmd/api

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
ENV TZ=Africa/Abidjan
ENV PORT=8080
COPY --from=builder /babisource-api /babisource-api
EXPOSE 8080
USER 65532:65532
ENTRYPOINT ["/babisource-api"]
