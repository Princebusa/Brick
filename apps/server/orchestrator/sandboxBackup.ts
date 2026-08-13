import { Sandbox } from "e2b";
import { WORKSPACE } from "./sandboxFs";
import {
  downloadFromS3,
  isS3Configured,
  projectBackupKey,
  uploadToS3,
} from "../lib/s3";

const ARCHIVE_PATH = "/tmp/workspace.tar.gz";

const TAR_CREATE = [
  "tar",
  "-czf",
  ARCHIVE_PATH,
  "--exclude=node_modules",
  "--exclude=.git",
  "--exclude=dist",
  "--exclude=.vite",
  "--exclude=e2b",
  "-C",
  WORKSPACE,
  ".",
].join(" ");

export async function backupSandboxToS3(sandboxId: string, projectId: string) {
  if (!isS3Configured()) {
    console.warn("S3 is not configured; skipping sandbox backup");
    return;
  }

  const sandbox = await Sandbox.connect(sandboxId);
  const result = await sandbox.commands.run(TAR_CREATE);

  if (result.exitCode !== 0) {
    throw new Error(result.stderr || "Failed to create sandbox backup archive");
  }

  const bytes = await sandbox.files.read(ARCHIVE_PATH, { format: "bytes" });
  await uploadToS3(projectBackupKey(projectId), bytes);
  console.log(`Backed up project ${projectId} to S3`);
}

export async function restoreSandboxFromS3(
  sandboxId: string,
  projectId: string
) {
  if (!isS3Configured()) {
    console.warn("S3 is not configured; skipping sandbox restore");
    return false;
  }

  const bytes = await downloadFromS3(projectBackupKey(projectId));
  if (!bytes) {
    console.log(`No S3 backup found for project ${projectId}`);
    return false;
  }

  const sandbox = await Sandbox.connect(sandboxId);
  await sandbox.files.write(ARCHIVE_PATH, new Blob([bytes]));
  const extract = await sandbox.commands.run(
    `tar -xzf ${ARCHIVE_PATH} -C ${WORKSPACE}`
  );

  if (extract.exitCode !== 0) {
    throw new Error(extract.stderr || "Failed to restore sandbox backup");
  }

  await sandbox.commands.run("npm install", {
    cwd: WORKSPACE,
  });

  console.log(`Restored project ${projectId} from S3`);
  return true;
}
