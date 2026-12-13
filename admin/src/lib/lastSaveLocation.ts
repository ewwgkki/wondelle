// 记住印记工具上次导出到的文件夹，下次点"导出"直接从那个文件夹开始，不用
// 每次都重新翻一遍。FileSystemFileHandle 可以直接存进 IndexedDB（结构化
// 克隆原生支持，localStorage 存不了这种对象）——存的是上次保存的那个文件
// 本身的 handle，showSaveFilePicker 的 startIn 选项接受"文件"handle 时，
// 会用它所在的文件夹当起始目录，不需要单独拿到父文件夹的 handle。
//
// 这几个类型 lib.dom.d.ts 里没有（File System Access API 还没进 TS 标准
// 类型库），MarkEditor.tsx 里原本的导出逻辑也是靠手动 cast 绕过去的，这里
// 延续同样的做法，不额外装类型包。
type FileSystemFileHandleLike = {
  queryPermission?: (opts: { mode: string }) => Promise<string>;
};

const DB_NAME = "wondelle-admin";
const STORE_NAME = "handles";
const KEY = "last-mark-export";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLastExportHandle(handle: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(handle, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // 存不了就算了（比如浏览器没有 IndexedDB），不影响这次导出本身
  }
}

export async function getLastExportHandle(): Promise<unknown | null> {
  try {
    const db = await openDb();
    const handle = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!handle) return null;
    // 权限可能已经过期（浏览器重启、用户手动撤销过），先确认还能用——
    // 拿着一个失效的 handle 传给 startIn 会导致 showSaveFilePicker 直接
    // 抛错，那样还不如干脆不传，走回默认目录。
    const typed = handle as FileSystemFileHandleLike;
    if (typeof typed.queryPermission !== "function") return handle;
    const permission = await typed.queryPermission({ mode: "read" });
    return permission === "granted" ? handle : null;
  } catch {
    return null;
  }
}
