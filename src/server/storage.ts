import { env } from "cloudflare:workers";

/** Deletes stored files; R2 takes up to 1000 keys per call. */
export async function deleteObjects(keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 1000) {
    await env.files.delete(keys.slice(i, i + 1000));
  }
}

export async function putObject(key: string, file: File): Promise<R2Object> {
  return env.files.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
  });
}

export function getObject(key: string): Promise<R2ObjectBody | null> {
  return env.files.get(key);
}
