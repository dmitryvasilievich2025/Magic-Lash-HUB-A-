export type Role = 'guest' | 'student' | 'specialist' | 'admin';
export type Kind = 'generate' | 'embed' | 'live' | 'video' | 'ask' | 'retrieve' | 'extract';

export const DAILY_LIMITS: Record<Kind, Record<Role, number>> = {
  generate: { guest: 0, student: 60, specialist: 250, admin: 600 },
  embed: { guest: 0, student: 0, specialist: 1000, admin: 3000 },
  live: { guest: 0, student: 20, specialist: 60, admin: 200 },
  video: { guest: 0, student: 0, specialist: 5, admin: 20 },
  ask: { guest: 0, student: 80, specialist: 300, admin: 800 },
  retrieve: { guest: 0, student: 200, specialist: 600, admin: 1500 },
  extract: { guest: 0, student: 0, specialist: 30, admin: 100 },
};

export const GUEST_LIMITS = {
  perIpPerHour: 20,
  perIpPerDay: 60,
  globalPerDay: 2000,
};

export class PolicyError extends Error {
  code: 'unauthenticated' | 'permission-denied' | 'invalid-argument';
  constructor(
    code: 'unauthenticated' | 'permission-denied' | 'invalid-argument',
    message: string
  ) {
    super(message);
    this.code = code;
    this.name = 'PolicyError';
  }
}

export const extractText = (resp: any): string => {
  if (typeof resp?.text === 'string') return resp.text;
  const parts = resp?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts)
    ? parts
        .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
        .map((p: any) => p.text)
        .join('')
    : '';
};
