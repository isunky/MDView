// Only selected, sanitized fragments reach this extension-origin database.
const db = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('mdview.chat-print.v1', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('parts')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

export async function parts<T>(run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const connection = await db()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = connection.transaction('parts', 'readwrite')
      const req = run(tx.objectStore('parts'))
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { connection.close() }
}
export const range = (job: string) => IDBKeyRange.bound(job + ':', job + ':\uffff')
