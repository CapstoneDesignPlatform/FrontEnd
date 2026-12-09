export interface SessionSnapshot {
  accessToken?: string;
  refreshToken?: string;
  sessionId?: string;
}
interface Dependencies {
  read(): SessionSnapshot;
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }>;
  save(tokens: { accessToken: string; refreshToken: string }): void;
  expire(): void;
  lock?<T>(operation: () => Promise<T>): Promise<T>;
}
/** Shared by both transports. A refresh response may only update its original session. */
export function createRefreshCoordinator(deps: Dependencies) {
  let pending: { sessionId: string; promise: Promise<string | undefined> } | undefined;
  const sameSession = (id: string | undefined) => !!id && deps.read().sessionId === id;
  const expire = (token: string, id: string | undefined) => {
    if (sameSession(id) && deps.read().accessToken === token) deps.expire();
  };
  async function recover(token: string, id: string | undefined): Promise<string | undefined> {
    if (!sameSession(id)) return;
    const current = deps.read();
    if (current.accessToken !== token) return current.accessToken;
    if (pending && pending.sessionId === id) return pending.promise;
    const operation = async () => {
      if (!sameSession(id)) return;
      const snapshot = deps.read();
      if (snapshot.accessToken !== token) return snapshot.accessToken;
      if (!snapshot.refreshToken) { expire(token, id); return; }
      try {
        const tokens = await deps.refresh(snapshot.refreshToken);
        if (!sameSession(id) || deps.read().accessToken !== token || deps.read().refreshToken !== snapshot.refreshToken) return;
        deps.save(tokens);
        return tokens.accessToken;
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (status === 401 || status === 403) {
          if (deps.read().refreshToken === snapshot.refreshToken) expire(token, id);
          return;
        }
        throw error;
      }
    };
    const entry = { sessionId: id!, promise: Promise.resolve(undefined) as Promise<string | undefined> };
    entry.promise = (deps.lock ? deps.lock(operation) : operation()).finally(() => {
      if (pending === entry) pending = undefined;
    });
    pending = entry;
    return entry.promise;
  }
  return { recover, expire, sameSession };
}
