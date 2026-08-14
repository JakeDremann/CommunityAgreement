import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { StoreData } from "./types.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "data", "store.json");
const empty: StoreData = { posts: [], candidates: [] };

export async function loadStore(): Promise<StoreData> {
  try { return JSON.parse(await readFile(file, "utf8")) as StoreData; }
  catch { return structuredClone(empty); }
}

export async function saveStore(data: StoreData): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2));
}
