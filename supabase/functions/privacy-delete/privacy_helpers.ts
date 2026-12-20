export type StorageListEntry = { id: string | null; name: string };

export function isSafeUserObjectPath(path: string, userId: string): boolean {
  const parts = String(path || "").split("/");
  return parts.length >= 2 && parts[0] === userId &&
    parts.every((part) => Boolean(part) && part !== "." && part !== "..");
}

export function splitStorageEntries(entries: StorageListEntry[]): { files: string[]; folders: string[] } {
  const files: string[] = [];
  const folders: string[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry.name !== "string" || !entry.name || entry.name === "." || entry.name === "..") continue;
    if (entry.id === null) folders.push(entry.name);
    else files.push(entry.name);
  }
  return { files, folders };
}

export function chunkPaths(paths: string[], max = 1000): string[][] {
  if (!Number.isInteger(max) || max < 1 || max > 1000) throw new RangeError("max must be between 1 and 1000");
  const batches: string[][] = [];
  for (let offset = 0; offset < paths.length; offset += max) batches.push(paths.slice(offset, offset + max));
  return batches;
}
