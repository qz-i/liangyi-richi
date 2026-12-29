export function createMemoryRoomStore() {
  const rooms = new Map();
  return {
    async load(code) {
      return rooms.has(code) ? structuredClone(rooms.get(code)) : null;
    },
    async insert(room) {
      if (rooms.has(room.code)) return false;
      rooms.set(room.code, structuredClone(room));
      return true;
    },
    async save(room, revision) {
      const entry = rooms.get(room.code);
      if (entry?.id !== room.id || entry.revision !== revision) return false;
      rooms.set(room.code, structuredClone(room));
      return true;
    },
    async remove(code, id, revision) {
      const entry = rooms.get(code);
      if (entry?.id !== id || entry.revision !== revision) return false;
      return rooms.delete(code);
    },
    async sweep(now) {
      for (const [code, room] of rooms) {
        if (room.expiresAt <= now) rooms.delete(code);
      }
    },
  };
}

export function createD1RoomStore(db) {
  const changes = async (sql, ...params) =>
    (await db.prepare(sql).bind(...params).run()).meta.changes > 0;

  // The plain D1 binding reads from the primary after a conditional write fails.
  return {
    async load(code) {
      const row = await db.prepare(
        'SELECT payload FROM rooms WHERE code = ?',
      ).bind(code).first();
      return row ? JSON.parse(row.payload) : null;
    },
    insert(room) {
      return changes('INSERT OR IGNORE INTO rooms (code, generation, revision, expires_at, payload) VALUES (?, ?, ?, ?, ?)',
        room.code, room.id, room.revision, room.expiresAt, JSON.stringify(room));
    },
    save(room, revision) {
      return changes('UPDATE rooms SET revision = ?, expires_at = ?, payload = ? WHERE code = ? AND generation = ? AND revision = ?',
        room.revision, room.expiresAt, JSON.stringify(room), room.code, room.id, revision);
    },
    remove(code, id, revision) {
      return changes('DELETE FROM rooms WHERE code = ? AND generation = ? AND revision = ?', code, id, revision);
    },
    async sweep(now) {
      await changes('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires_at <= ? ORDER BY expires_at LIMIT 64)',
        now);
    },
  };
}
