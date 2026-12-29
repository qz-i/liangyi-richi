const DATABASE = 'liangyi-study-records';
const STORE = 'hands';
const META = 'metadata';
const LIMIT = 80;
let opening;

function roundFrom(view) {
  const winds = { 27: '东', 28: '南', 29: '西', 30: '北' };
  const wind = winds[view?.roundWind];
  return wind && Number.isInteger(view.handNumber) ? `${wind}${['一', '二', '三', '四'][view.handNumber - 1] ?? view.handNumber}局` : null;
}

export function metadataForRecord(record) {
  const last = record?.frames?.at(-1)?.view;
  const round = record?.round ?? roundFrom(last);
  const honba = Number.isInteger(record?.honba) ? record.honba : Number.isInteger(last?.honba) ? last.honba : null;
  const reportedDelta = last?.result?.deltas?.[record?.seat];
  const delta = Number.isFinite(record?.delta) ? record.delta : Number.isFinite(reportedDelta) ? reportedDelta : null;
  const modeName = record?.mode === 'solo' ? '单人' : record?.mode === 'local' ? '同屏' : record?.mode === 'online' ? '在线' : '对局';
  const title = round ? `${modeName} · ${round}` : `${modeName} · 第${(record?.seat ?? 0) + 1}席`;
  return { id: record.id, mode: record.mode, date: record.date, seat: record.seat, title, round, honba, delta };
}

function database() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('IndexedDB is unavailable'));
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = event => {
      const db = request.result;
      const tx = request.transaction;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      const hadMetadata = db.objectStoreNames.contains(META);
      const metadata = db.objectStoreNames.contains(META)
        ? tx.objectStore(META) : db.createObjectStore(META, { keyPath: 'id' });
      if (event.oldVersion > 0 && !hadMetadata) {
        const cursor = tx.objectStore(STORE).openCursor();
        cursor.onsuccess = () => {
          const entry = cursor.result;
          if (!entry) return;
          metadata.put(metadataForRecord(entry.value));
          entry.continue();
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error || new Error('Could not open record database')); };
    request.onblocked = () => { opening = null; reject(new Error('Record database is blocked')); };
  });
  return opening;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Record database request failed'));
  });
}

function complete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Record database transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('Record database transaction was aborted'));
  });
}

export async function saveRecord(record) {
  if (!record || typeof record.id !== 'string' || !Array.isArray(record.frames) || !record.frames.length) {
    throw new TypeError('Invalid hand record');
  }
  const db = await database();
  const tx = db.transaction([STORE, META], 'readwrite');
  const hands = tx.objectStore(STORE);
  const metadata = tx.objectStore(META);
  hands.put(record);
  metadata.put(metadataForRecord(record));
  const allRequest = metadata.getAll();
  allRequest.onsuccess = () => {
    const all = allRequest.result.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    for (const old of all.slice(LIMIT)) {
      hands.delete(old.id);
      metadata.delete(old.id);
    }
  };
  await complete(tx);
  return metadataForRecord(record);
}

export async function listRecords() {
  const db = await database();
  const all = await requestResult(db.transaction(META, 'readonly').objectStore(META).getAll());
  return all.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export async function readRecord(id) {
  const db = await database();
  return (await requestResult(db.transaction(STORE, 'readonly').objectStore(STORE).get(String(id)))) ?? null;
}

// Keep completed computations with their own hand so normal eviction also
// removes them. A late worker result must never resurrect an evicted hand.
export async function saveAnalysis(id, date, tag, rows) {
  const db=await database();
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
  const req=store.get(String(id));
  req.onsuccess=()=>{
    const r=req.result;
    if(!r||r.date!==date)return;
    const prior=r.study?.tag===tag?r.study.rows:{};
    store.put({...r,study:{tag,rows:{...prior,...rows}}});
  };
  await complete(tx);
}
