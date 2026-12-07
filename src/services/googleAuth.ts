export interface GoogleSessionState {
  connected: boolean;
  email: string;
  accessToken: string;
  expiresAt: number;
}

const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

let memorySession: GoogleSessionState = {
  connected: false,
  email: '',
  accessToken: '',
  expiresAt: 0,
};

export function getGoogleSession(): GoogleSessionState {
  if (memorySession.connected && Date.now() > memorySession.expiresAt) {
    memorySession = { connected: false, email: '', accessToken: '', expiresAt: 0 };
  }
  return memorySession;
}

export function isGoogleScriptReady(): boolean {
  const g = (window as unknown as { google?: { accounts?: { oauth2?: unknown } } })
    .google;
  return Boolean(g?.accounts?.oauth2);
}

export async function signInWithGoogle(
  clientId: string,
  expectedOwnerEmail?: string,
): Promise<GoogleSessionState> {
  if (!clientId.trim()) {
    throw new Error(
      'חסר מזהה לקוח (Google OAuth Client ID) בהגדרות. פתח את לשונית "הגדרות" ובצע את ההגדרה הקצרה של Google Cloud.',
    );
  }
  if (!isGoogleScriptReady()) {
    throw new Error(
      'ספריית ההתחברות של Google עדיין בטעינה או שחסומה. רענן את הדף ונסה שוב.',
    );
  }

  const oauth2 = (
    window as unknown as {
      google: {
        accounts: {
          oauth2: {
            initTokenClient: (config: {
              client_id: string;
              scope: string;
              hint?: string;
              callback: (resp: {
                access_token?: string;
                expires_in?: number;
                error?: string;
              }) => void;
            }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          };
        };
      };
    }
  ).google.accounts.oauth2;

  const tokenResp = await new Promise<{ accessToken: string; expiresIn: number }>(
    (resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: SCOPES,
        hint: expectedOwnerEmail || undefined,
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error || 'התחברות Google בוטלה.'));
            return;
          }
          resolve({
            accessToken: resp.access_token,
            expiresIn: resp.expires_in ?? 3500,
          });
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    },
  );

  // Verify signed-in account email
  const userInfoRes = await fetch(
    'https://www.googleapis.com/oauth2/v3/userinfo',
    {
      headers: { Authorization: `Bearer ${tokenResp.accessToken}` },
    },
  );
  if (!userInfoRes.ok) {
    throw new Error('לא ניתן היה לאמת את כתובת חשבון Google.');
  }
  const info = (await userInfoRes.json()) as { email?: string };
  const email = (info.email || '').toLowerCase().trim();

  if (
    expectedOwnerEmail &&
    expectedOwnerEmail.trim() &&
    email !== expectedOwnerEmail.trim().toLowerCase()
  ) {
    // Immediately revoke token for wrong account
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenResp.accessToken)}`,
      { method: 'POST' },
    ).catch(() => {});
    throw new Error(
      `התחברת עם חשבון ${email}, אך האפליקציה נעולה לחשבון ${expectedOwnerEmail} בלבד לשמירה על פרטיות הדרייב והמייל.`,
    );
  }

  memorySession = {
    connected: true,
    email,
    accessToken: tokenResp.accessToken,
    expiresAt: Date.now() + (tokenResp.expiresIn - 60) * 1000,
  };
  return memorySession;
}

export async function revokeGoogleSession(): Promise<void> {
  const token = memorySession.accessToken;
  memorySession = { connected: false, email: '', accessToken: '', expiresAt: 0 };
  if (token) {
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`,
      { method: 'POST' },
    ).catch(() => {});
  }
}
