import { isTauri } from "@tauri-apps/api/core";

/**
 * 轻量键值持久化。Tauri 环境下落到 plugin-store（应用数据目录下的 settings.json），
 * 纯浏览器开发时退化为 localStorage，保证 `npm run dev` 也能跑。
 */
export interface Persist {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  /** 立即写盘（autoSave 有 300ms 防抖，退出前需要显式调用） */
  flush(): Promise<void>;
}

const FILE = "settings.json";

async function createTauriPersist(): Promise<Persist> {
  const { load } = await import("@tauri-apps/plugin-store");
  const store = await load(FILE, { autoSave: 300, defaults: {} });
  return {
    get: (key) => store.get(key),
    set: (key, value) => store.set(key, value),
    flush: () => store.save(),
  };
}

function createLocalPersist(): Persist {
  const prefix = "mdedit:";
  return {
    async get<T>(key: string) {
      const raw = localStorage.getItem(prefix + key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    },
    async set(key, value) {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    },
    async flush() {},
  };
}

let instance: Promise<Persist> | null = null;

export function persist(): Promise<Persist> {
  if (!instance) {
    instance = isTauri() ? createTauriPersist() : Promise.resolve(createLocalPersist());
  }
  return instance;
}
