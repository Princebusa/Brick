import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "../config";

let client: S3Client | null = null;

function getClient() {
  if (!client) {
    client = new S3Client({
      region: config.AWS_REGION,
      credentials:
        config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY
          ? {
              accessKeyId: config.AWS_ACCESS_KEY_ID,
              secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
            }
          : undefined,
    });
  }
  return client;
}

function requireBucket() {
  if (!config.S3_BUCKET) {
    throw new Error("S3_BUCKET is not set");
  }
  return config.S3_BUCKET;
}

export function isS3Configured() {
  return Boolean(
    config.S3_BUCKET && config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY
  );
}

export function projectBackupKey(projectId: string) {
  return `projects/${projectId}/workspace.tar.gz`;
}

export async function uploadToS3(key: string, body: Uint8Array) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: requireBucket(),
      Key: key,
      Body: body,
      ContentType: "application/gzip",
    })
  );
}

export async function downloadFromS3(key: string) {
  try {
    const result = await getClient().send(
      new GetObjectCommand({
        Bucket: requireBucket(),
        Key: key,
      })
    );

    if (!result.Body) {
      return null;
    }

    return result.Body.transformToByteArray();
  } catch (error) {
    const name = (error as { name?: string }).name;
    if (name === "NoSuchKey" || name === "NotFound") {
      return null;
    }
    throw error;
  }
}
