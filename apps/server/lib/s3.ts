import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

function getBucket() {
  return process.env.S3_BUCKET || "";
}

function getClient() {
  const region = process.env.AWS_REGION || "us-east-1";

  return new S3Client({
    region,
    credentials:
      process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined,
  });
}

export function isS3Configured() {
  return Boolean(
    getBucket() &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
  );
}

export function projectBackupKey(projectId: string) {
  return `projects/${projectId}/workspace.tar.gz`;
}

export async function uploadToS3(key: string, body: Uint8Array) {
  const bucket = getBucket();
  if (!bucket) {
    throw new Error("S3_BUCKET is not set");
  }

  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: "application/gzip",
    })
  );
}

export async function downloadFromS3(key: string) {
  const bucket = getBucket();
  if (!bucket) {
    throw new Error("S3_BUCKET is not set");
  }

  const client = getClient();

  try {
    const result = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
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
