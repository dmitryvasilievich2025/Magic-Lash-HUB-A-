import { DAILY_LIMITS, GUEST_LIMITS, type Kind, type Role } from './policy.ts';

export interface CounterStore {
  increment(key: string, max: number, ttlHours: number): Promise<boolean>;
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export const dayKey = (d = new Date()): string => d.toISOString().slice(0, 10).replace(/-/g, '');
export const hourKey = (d = new Date()): string => d.toISOString().slice(0, 13).replace(/[-T]/g, '');

export const consume = async (
  store: CounterStore,
  key: string,
  max: number,
  ttlHours: number,
  message: string
): Promise<void> => {
  if (max <= 0) throw new RateLimitError(message);
  const ok = await store.increment(key, max, ttlHours);
  if (!ok) throw new RateLimitError(message);
};

export interface DynamicGuestLimits {
  perIpPerHour: number;
  perIpPerDay: number;
  globalPerDay: number;
}

export const guestGuard = async (
  store: CounterStore,
  ipHash: string,
  override?: Partial<DynamicGuestLimits>
): Promise<void> => {
  const g = { ...GUEST_LIMITS, ...override };
  await consume(store, `guest_${ipHash}_${hourKey()}`, g.perIpPerHour, 2, 'Забагато запитів. Спробуйте за годину.');
  await consume(store, `guest_${ipHash}_${dayKey()}`, g.perIpPerDay, 26, 'Денний ліміт чату вичерпано.');
  await consume(store, `guest_all_${dayKey()}`, g.globalPerDay, 26, 'Чат тимчасово перевантажений. Спробуйте пізніше.');
};

export const spend = async (
  store: CounterStore,
  caller: { uid: string; role: Role },
  kind: Kind,
  customMax?: number
): Promise<void> => {
  const max = typeof customMax === 'number' && Number.isFinite(customMax) ? customMax : DAILY_LIMITS[kind][caller.role];
  await consume(
    store,
    `${caller.uid}_${kind}_${dayKey()}`,
    max,
    26,
    'Денний ліміт запитів до ШІ вичерпано. Спробуйте завтра.'
  );
};

export const memoryCounterStore = (): CounterStore => {
  const map = new Map<string, { count: number; expiresAt: number }>();
  return {
    async increment(key, max, ttlHours) {
      const now = Date.now();
      const entry = map.get(key);
      if (!entry || entry.expiresAt <= now) {
        if (max < 1) return false;
        map.set(key, { count: 1, expiresAt: now + ttlHours * 3600_000 });
        return true;
      }
      if (entry.count >= max) return false;
      entry.count += 1;
      return true;
    },
  };
};
