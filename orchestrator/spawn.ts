import { readFile } from "node:fs/promises";
import path from "node:path";
import * as k8s from "@kubernetes/client-node";

const RUNNER_IMAGE = process.env.RUNNER_IMAGE as string;
const RUNNER_PORT = Number(process.env.RUNNER_PORT) as number;
const PREVIEW_PORT = Number(process.env.PREVIEW_PORT) as number;
const NAMESPACE = process.env.K8S_NAMESPACE as string;
const S3_BOILERPLATE_URI = process.env.S3_BOILERPLATE_URI as string;
const AWS_SECRET_NAME = process.env.AWS_SECRET_NAME as string;
const RUNNER_SECRET_NAME = process.env.RUNNER_SECRET_NAME as string;
const INGRESS_DOMAIN = process.env.INGRESS_DOMAIN as string;
const INGRESS_CLASS = process.env.INGRESS_CLASS as string;

export type SpawnResult = {
  projectId: string;
  name: string;
  namespace: string;
  runnerUrl: string;
  previewUrl: string;
};

function resourceName(projectId: string) {
  const base = `proj-${projectId}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return base.slice(0, 63).replace(/-+$/g, "");
}

function renderTemplate(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = vars[key];
    if (value === undefined) {
      throw new Error(`Missing template var: ${key}`);
    }
    return value;
  });
}

function loadKubeConfig() {
  const kc = new k8s.KubeConfig();
  if (process.env.KUBERNETES_SERVICE_HOST) {
    kc.loadFromCluster();
  } else {
    kc.loadFromDefault();
  }
 
  return kc;
}

export async function spawnProjectPod(projectId: string): Promise<SpawnResult> {
  const name = resourceName(projectId);
  const templatePath = path.join(process.cwd(), "k8s", "service.yml");
  const template = await readFile(templatePath, "utf8");

  const rendered = renderTemplate(template, {
    NAME: name,
    NAMESPACE: NAMESPACE,
    PROJECT_ID: projectId.toLowerCase(),
    RUNNER_IMAGE,
    RUNNER_PORT: String(RUNNER_PORT),
    PREVIEW_PORT: String(PREVIEW_PORT),
    S3_BOILERPLATE_URI,
    AWS_SECRET_NAME,
    RUNNER_SECRET_NAME,
    INGRESS_DOMAIN,
    INGRESS_CLASS,
  });

  const kc = loadKubeConfig();

 
  const client = k8s.KubernetesObjectApi.makeApiClient(kc);
  const objects = k8s.loadAllYaml(rendered) as k8s.KubernetesObject[];

  for (const obj of objects) {
    if (!obj || !obj.kind || !obj.metadata) {
      continue;
    }

    try {
      // @ts-ignore
      await client.read(obj);
      await client.patch(obj);
    } catch (error: unknown) {
      const status = (error as { code?: number }).code;
      if (status === 404) {
        await client.create(obj);
      } else {
        throw error;
      }
    }
  }

  return {
    projectId,
    name,
    namespace: NAMESPACE,
    runnerUrl: `https://${projectId.toLowerCase()}-runner.${INGRESS_DOMAIN}`,
    previewUrl: `https://${projectId.toLowerCase()}.${INGRESS_DOMAIN}`,
  };
}

export async function destroyProjectPod(projectId: string) {
  const name = resourceName(projectId);
  const kc = loadKubeConfig();
  const client = k8s.KubernetesObjectApi.makeApiClient(kc);

  const kinds = [
    { apiVersion: "networking.k8s.io/v1", kind: "Ingress" },
    { apiVersion: "v1", kind: "Service" },
    { apiVersion: "apps/v1", kind: "Deployment" },
  ] as const;

  for (const meta of kinds) {
    const obj: k8s.KubernetesObject = {
      apiVersion: meta.apiVersion,
      kind: meta.kind,
      metadata: { name, namespace: NAMESPACE },
    };

    try {
      await client.delete(obj);
    } catch (error: unknown) {
      const status = (error as { code?: number }).code;
      if (status !== 404) {
        throw error;
      }
    }
  }
}
