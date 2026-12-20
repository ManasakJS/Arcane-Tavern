import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface VerifiedAuthUser {
  uid: string;
  name?: string;
}

export interface AuthVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedAuthUser | null>;
}

export type FirebaseAdminRuntime =
  | {
      enabled: true;
      db: Firestore;
      authVerifier: AuthVerifier;
      verifyRankedStore?: () => Promise<boolean>;
    }
  | {
      enabled: false;
    };

export interface ServerAuditEntry {
  correlationId: string;
  uid: string;
  action: string;
  resourceId?: string;
  status: 'OK' | 'REJECTED' | 'ERROR';
  reason?: string;
}

export function logServerAudit(entry: ServerAuditEntry): void {
  if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
    return;
  }
  const payload = {
    ts: new Date().toISOString(),
    correlationId: entry.correlationId,
    uid: entry.uid,
    action: entry.action,
    ...(entry.resourceId ? { resourceId: entry.resourceId } : {}),
    status: entry.status,
    ...(entry.reason ? { reason: entry.reason } : {}),
  };
  console.info(`[audit] ${JSON.stringify(payload)}`);
}

function getOrCreateAppFromServiceAccount(rawJson: string): App {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0]!;
  }
  const parsed = JSON.parse(rawJson) as ServiceAccount & {
    project_id?: string;
    private_key?: string;
  };
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  const projectId =
    typeof parsed.project_id === 'string'
      ? parsed.project_id
      : parsed.projectId;
  return initializeApp({
    credential: cert(parsed),
    ...(projectId ? { projectId } : {}),
  });
}

function getOrCreateAppFromAcd(): App {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0]!;
  }
  return initializeApp({
    credential: applicationDefault(),
  });
}

function createAuthVerifier(app: App): AuthVerifier {
  const auth = getAuth(app);
  return {
    async verifyIdToken(idToken: string): Promise<VerifiedAuthUser | null> {
      const trimmed = typeof idToken === 'string' ? idToken.trim() : '';
      if (!trimmed) return null;
      try {
        const decoded = await auth.verifyIdToken(trimmed);
        if (!decoded?.uid) return null;
        const name =
          typeof decoded.name === 'string' && decoded.name.trim()
            ? decoded.name.trim().slice(0, 24)
            : undefined;
        return {
          uid: decoded.uid,
          ...(name ? { name } : {}),
        };
      } catch {
        return null;
      }
    },
  };
}

// Keep the deployed ranked server health gate read-only and fail closed.
function rankedStoreVerifier(app: App, db: Firestore): () => Promise<boolean> {
  return async () => {
    const project = app.options.projectId;
    const credential = app.options.credential;
    if (project !== 'arcane-tavern-playtest' || !credential) return false;
    const required = ['datastore.databases.get', 'datastore.entities.get', 'datastore.entities.create', 'datastore.entities.update'];
    try {
      const { access_token } = await credential.getAccessToken();
      const response = await fetch(
        'https://cloudresourcemanager.googleapis.com/v1/projects/' + project + ':testIamPermissions',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ permissions: required }),
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
        },
      );
      if (!response.ok) return false;
      const grant = await response.json() as { permissions?: string[] };
      if (!required.every(permission => grant.permissions?.includes(permission))) return false;
      await db.doc('_arcaneHealth/railway').get();
      return true;
    } catch {
      return false;
    }
  };
}

export function initFirebaseAdminFromEnv(): FirebaseAdminRuntime {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (serviceAccountJson) {
    try {
      const app = getOrCreateAppFromServiceAccount(serviceAccountJson);
      const db = getFirestore(app);
      return {
        enabled: true,
        db,
        authVerifier: createAuthVerifier(app),
        verifyRankedStore: rankedStoreVerifier(app, db),
      };
    } catch {
      console.error('[firebase-admin] Failed to initialize from FIREBASE_SERVICE_ACCOUNT_JSON');
      return { enabled: false };
    }
  }

  const adcPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (adcPath) {
    try {
      const app = getOrCreateAppFromAcd();
      return {
        enabled: true,
        db: getFirestore(app),
        authVerifier: createAuthVerifier(app),
      };
    } catch {
      console.error('[firebase-admin] Failed to initialize from GOOGLE_APPLICATION_CREDENTIALS');
      return { enabled: false };
    }
  }

  return { enabled: false };
}
