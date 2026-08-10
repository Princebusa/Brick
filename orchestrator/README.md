# orchestrator

Spawns one Kubernetes pod per project: S3 React boilerplate (init) + runner container, Service, and Ingress.

## Run

```bash
bun install
bun run dev
```

## API

- `POST /projects/:projectId/spawn` — create Deployment + Service + Ingress
- `DELETE /projects/:projectId` — tear down those resources
- `GET /health`

## Env

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3100` | HTTP port |
| `RUNNER_IMAGE` | `prince137/brick-runner:1.0` | Runner image |
| `RUNNER_PORT` | `4000` | Runner Socket.IO / HTTP |
| `PREVIEW_PORT` | `5173` | User preview port |
| `K8S_NAMESPACE` | `default` | Target namespace |
| `S3_BOILERPLATE_URI` | `s3://brick-templates/react-boilerplate/` | Boilerplate prefix |
| `AWS_SECRET_NAME` | `aws-credentials` | Secret with AWS keys |
| `RUNNER_SECRET_NAME` | `runner-credentials` | Optional `RUNNER_TOKEN` |
| `INGRESS_DOMAIN` | `localhost` | Base domain for hosts |
| `INGRESS_CLASS` | `nginx` | Ingress class |

## K8s secrets (once)

```bash
kubectl create secret generic aws-credentials \
  --from-literal=AWS_ACCESS_KEY_ID=... \
  --from-literal=AWS_SECRET_ACCESS_KEY=... \
  --from-literal=AWS_DEFAULT_REGION=ap-south-1

kubectl create secret generic runner-credentials \
  --from-literal=RUNNER_TOKEN=...
```

## Ingress hosts

- Runner: `https://{projectId}-runner.{INGRESS_DOMAIN}` → port 4000
- Preview: `https://{projectId}.{INGRESS_DOMAIN}` → port 5173

Manifest template: `k8s/service.yml`
