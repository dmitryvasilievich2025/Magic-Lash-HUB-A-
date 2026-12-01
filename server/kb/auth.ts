import { createVerify } from 'node:crypto';
import type { Request } from 'express';
import type { Role } from './policy.ts';
import { AUDIENCES, type Audience, type KbEntry } from './types.ts';

export const FIREBASE_PROJECT_ID = 'magic-lash-hub-ai';
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const ADMIN_EMAILS = new Set([
  'dmitry.vasilievich@gmail.com',
  'mgmstudio.is@gmail.com',
  'mglstudio.is@gmail.com',
  'mgstudio.is@gmail.com',
]);

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  certCache = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

export interface DecodedFirebaseToken {
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  email?: string;
  email_verified?: boolean;
  firebase?: { sign_in_provider?: string };
}

function decodeBase64Url(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedFirebaseToken | null> {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8'));
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as DecodedFirebaseToken;

    if (header?.alg !== 'RS256' || typeof header?.kid !== 'string') return null;
    if (!payload?.sub || typeof payload.sub !== 'string') return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(payload.exp) || payload.exp <= nowSec) return null;
    if (!Number.isFinite(payload.iat) || payload.iat > nowSec + 300) return null;

    let certs = await getGoogleCerts();
    let pem = certs[header.kid];
    if (!pem) {
      certCache = null;
      certs = await getGoogleCerts();
      pem = certs[header.kid];
    }
    if (!pem) return null;

    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sig = decodeBase64Url(parts[2]);
    if (!verifier.verify(pem, sig)) return null;

    return payload;
  } catch {
    return null;
  }
}

export interface ResolvedCaller {
  uid: string | null;
  role: Role;
  idToken: string | null;
  email?: string;
}

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

export async function resolveCallerFromToken(idToken?: string | null): Promise<ResolvedCaller> {
  if (!idToken) return { uid: null, role: 'guest', idToken: null };
  const decoded = await verifyFirebaseIdToken(idToken);
  if (!decoded) return { uid: null, role: 'guest', idToken: null };

  if (decoded.firebase?.sign_in_provider === 'anonymous') {
    return { uid: null, role: 'guest', idToken: null };
  }

  const email = (decoded.email || '').toLowerCase();
  if (decoded.email_verified === true && email && ADMIN_EMAILS.has(email)) {
    return { uid: decoded.sub, role: 'admin', idToken, email: decoded.email };
  }

  try {
    const res = await fetch(`${FIRESTORE_BASE}/users/${encodeURIComponent(decoded.sub)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.ok) {
      const doc = (await res.json()) as any;
      const roleVal = doc?.fields?.role?.stringValue;
      if (roleVal === 'admin' || roleVal === 'specialist' || roleVal === 'student') {
        return { uid: decoded.sub, role: roleVal, idToken, email: decoded.email };
      }
    }
  } catch {
    // Fallback to student for authenticated non-anonymous account
  }

  return { uid: decoded.sub, role: 'student', idToken, email: decoded.email };
}

export async function resolveCallerFromRequest(req: Request): Promise<ResolvedCaller> {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return resolveCallerFromToken(match ? match[1] : null);
}

// ─── Firestore REST helpers using caller's Bearer token ─────────────────────

function fromFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(fromFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function toFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function docToKbEntry(doc: any): KbEntry | null {
  const f = doc?.fields;
  if (!f) return null;
  const obj = fromFirestoreValue({ mapValue: { fields: f } }) as any;
  if (!obj || typeof obj.title !== 'string' || typeof obj.content !== 'string') return null;
  const vis = AUDIENCES.includes(obj.visibility) ? (obj.visibility as Audience) : undefined;
  return {
    type: obj.type || 'text',
    category: obj.category || 'faq',
    title: obj.title,
    content: obj.content,
    ...(vis ? { visibility: vis } : {}),
    status: obj.status === 'archived' ? 'archived' : 'approved',
    origin: obj.origin,
    authorUid: obj.authorUid,
    sourceUrl: obj.sourceUrl || obj.metadata?.sourceUrl,
    metadata: obj.metadata || { tags: [] },
  };
}

export async function firestoreGetKnowledgeEntry(
  entryId: string,
  idToken: string
): Promise<KbEntry | null> {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/knowledgeBase/${encodeURIComponent(entryId)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return null;
    const doc = await res.json();
    return docToKbEntry(doc);
  } catch {
    return null;
  }
}

export async function firestoreListKnowledgeEntries(
  idToken: string,
  pageSize = 300
): Promise<Array<{ id: string; entry: KbEntry }>> {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/knowledgeBase?pageSize=${pageSize}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as any;
    const docs = Array.isArray(json?.documents) ? json.documents : [];
    const out: Array<{ id: string; entry: KbEntry }> = [];
    for (const doc of docs) {
      const name = String(doc?.name || '');
      const id = name.split('/').pop() || '';
      const entry = docToKbEntry(doc);
      if (id && entry) out.push({ id, entry });
    }
    return out;
  } catch {
    return [];
  }
}

export async function firestoreSaveKnowledgeEntry(
  entryId: string,
  entry: KbEntry,
  idToken: string
): Promise<boolean> {
  try {
    const now = new Date().toISOString();
    const payload = {
      type: entry.type || 'text',
      category: entry.category || 'faq',
      title: entry.title,
      content: entry.content,
      status: entry.status || 'approved',
      ...(entry.visibility ? { visibility: entry.visibility } : {}),
      ...(entry.origin ? { origin: entry.origin } : {}),
      ...(entry.authorUid ? { authorUid: entry.authorUid } : {}),
      ...(entry.sourceUrl ? { sourceUrl: entry.sourceUrl } : {}),
      metadata: {
        tags: entry.metadata?.tags ?? [],
        ...(entry.sourceUrl ? { sourceUrl: entry.sourceUrl } : {}),
        uploadDate: (entry.metadata?.uploadDate as string) || now,
        lastUpdated: now,
      },
    };
    const fields = toFirestoreValue(payload).mapValue.fields;
    const res = await fetch(`${FIRESTORE_BASE}/knowledgeBase/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function firestoreGetAiSettings(idToken: string): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/aiSettings/ari`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return null;
    const doc = (await res.json()) as any;
    if (!doc?.fields) return null;
    return fromFirestoreValue({ mapValue: { fields: doc.fields } }) as Record<string, any>;
  } catch {
    return null;
  }
}

export async function firestoreSaveAiSettings(
  settings: Record<string, any>,
  actor: { uid: string; email?: string; idToken: string }
): Promise<boolean> {
  try {
    const payload = {
      ...settings,
      updatedBy: actor.uid,
      ...(actor.email ? { updatedByEmail: actor.email.slice(0, 256) } : {}),
    };
    const fields = toFirestoreValue(payload).mapValue.fields;
    fields.updatedAt = { timestampValue: new Date().toISOString() };
    const res = await fetch(`${FIRESTORE_BASE}/aiSettings/ari`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${actor.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

