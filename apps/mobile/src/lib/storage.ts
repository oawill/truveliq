import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Key/value storage backed by the OS keychain/keystore (expo-secure-store).
 * SecureStore limits values (~2KB on some platforms), so large values (Supabase sessions) are chunked.
 * On web (dev preview only) falls back to localStorage.
 */
const CHUNK = 1800;
const isWeb = Platform.OS === "web";
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");

async function rawGet(k: string) { return isWeb ? (typeof localStorage !== "undefined" ? localStorage.getItem(k) : null) : SecureStore.getItemAsync(safeKey(k)); }
async function rawSet(k: string, v: string) { if (isWeb) { localStorage.setItem(k, v); } else { await SecureStore.setItemAsync(safeKey(k), v); } }
async function rawDel(k: string) { if (isWeb) { localStorage.removeItem(k); } else { await SecureStore.deleteItemAsync(safeKey(k)); } }

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await rawGet(`${key}.n`);
    if (!n) return rawGet(key);
    let out = "";
    for (let i = 0; i < Number(n); i++) {
      const part = await rawGet(`${key}.${i}`);
      if (part == null) return null;
      out += part;
    }
    return out;
  },
  async setItem(key: string, value: string): Promise<void> {
    await secureStorage.removeItem(key);
    if (value.length <= CHUNK) return rawSet(key, value);
    const parts = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < parts; i++) await rawSet(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await rawSet(`${key}.n`, String(parts));
  },
  async removeItem(key: string): Promise<void> {
    const n = await rawGet(`${key}.n`);
    if (n) { for (let i = 0; i < Number(n); i++) await rawDel(`${key}.${i}`); await rawDel(`${key}.n`); }
    await rawDel(key);
  },
};
