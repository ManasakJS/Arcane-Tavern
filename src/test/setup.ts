function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(String(key)) ? store.get(String(key))! : null;
    },
    key(index: number) {
      const keys = Array.from(store.keys());
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    removeItem(key: string) {
      store.delete(String(key));
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };
}

function hasValidStorage(storage: unknown): storage is Storage {
  if (!storage || typeof storage !== 'object') return false;
  const s = storage as Partial<Storage>;
  return (
    typeof s.getItem === 'function' &&
    typeof s.setItem === 'function' &&
    typeof s.removeItem === 'function' &&
    typeof s.clear === 'function'
  );
}

function ensureLocalStorage(target: Record<string, unknown>, fallback: Storage): void {
  let current: unknown;
  try {
    current = target.localStorage;
  } catch {
    current = undefined;
  }
  if (hasValidStorage(current)) return;
  try {
    Object.defineProperty(target, 'localStorage', {
      value: fallback,
      configurable: true,
      writable: true,
    });
  } catch {
    target.localStorage = fallback;
  }
}

const memoryStorage = createMemoryStorage();
ensureLocalStorage(globalThis as unknown as Record<string, unknown>, memoryStorage);
if (typeof window !== 'undefined') {
  ensureLocalStorage(window as unknown as Record<string, unknown>, memoryStorage);
}
