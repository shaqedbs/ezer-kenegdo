import React, { useEffect, useState } from 'react';
import {
  Fingerprint,
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import {
  authenticateDeviceBiometric,
  hashPin,
  isBiometricSupported,
  registerDeviceBiometric,
  verifyPin,
} from '../core/authCrypto';
import type { AppSettings } from '../types/material';

interface LockScreenProps {
  settings: AppSettings;
  reasonMessage?: string;
  onUnlock: () => void;
  onSaveSecuritySetup: (patch: Partial<AppSettings>) => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  settings,
  reasonMessage,
  onUnlock,
  onSaveSecuritySetup,
}) => {
  const isFirstSetup = !settings.pinHash || !settings.pinSalt;
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [enableBiometricOnSetup, setEnableBiometricOnSetup] = useState(true);

  useEffect(() => {
    isBiometricSupported().then(setBiometricAvailable);
  }, []);

  const handleBiometricUnlock = async () => {
    if (!settings.biometricCredential) return;
    setError('');
    setBusy(true);
    try {
      const ok = await authenticateDeviceBiometric(settings.biometricCredential);
      if (ok) {
        onUnlock();
      } else {
        setError('הזיהוי הביומטרי בוטל. ניתן לפתוח באמצעות הקוד האישי.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה באימות ביומטרי');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isFirstSetup) {
      if (pin.trim().length < 4) {
        setError('יש לבחור קוד או סיסמה באורך 4 תווים לפחות.');
        return;
      }
      if (pin !== confirmPin) {
        setError('הסיסמאות אינן תואמות.');
        return;
      }
      setBusy(true);
      try {
        const { hash, salt } = await hashPin(pin.trim());
        const patch: Partial<AppSettings> = {
          pinHash: hash,
          pinSalt: salt,
        };
        if (biometricAvailable && enableBiometricOnSetup) {
          try {
            patch.biometricCredential = await registerDeviceBiometric(
              settings.ownerEmail,
              settings.teacherName,
            );
          } catch {
            // Biometric registration is optional during initial setup
          }
        }
        onSaveSecuritySetup(patch);
        onUnlock();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!pin.trim()) {
      setError('יש להזין קוד כניסה.');
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyPin(
        pin.trim(),
        settings.pinHash!,
        settings.pinSalt!,
      );
      if (!ok) {
        setError('קוד או סיסמה שגויים. נסה שוב.');
        return;
      }
      onUnlock();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lock-screen">
      <div className="lock-card">
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <img
            src={`${import.meta.env.BASE_URL}logo-orot-rashi.png`}
            alt="לוגו ת״ת אורות רש״י"
            style={{ width: 72, height: 72, objectFit: 'contain' }}
          />
          <h1
            style={{
              margin: 0,
              fontSize: '1.55rem',
              color: 'var(--ink-primary)',
              fontFamily: 'var(--font-display)',
            }}
          >
            עזר כנגדו
          </h1>
          <div style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            מערכת הוראה אישית • ת״ת אורות רש״י נתניה
          </div>
        </div>

        {reasonMessage ? (
          <div className="pill-badge pill-warn" style={{ justifyContent: 'center' }}>
            <ShieldCheck size={16} />
            <span>{reasonMessage}</span>
          </div>
        ) : null}

        {!isFirstSetup && settings.biometricCredential && biometricAvailable ? (
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleBiometricUnlock}
            disabled={busy}
            style={{ width: '100%', minHeight: 52, fontSize: '1rem' }}
          >
            <Fingerprint size={22} />
            <span>פתיחה מהירה בטביעת אצבע / זיהוי פנים</span>
          </button>
        ) : null}

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'right' }}
        >
          <div className="field">
            <label htmlFor="pin-input">
              {isFirstSetup ? 'קבע קוד כניסה / סיסמה אישית (לפחות 4 תווים):' : 'קוד כניסה או סיסמה:'}
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="pin-input"
                type={showPin ? 'text' : 'password'}
                className="input"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={isFirstSetup ? 'לדוגמה: 2468 או סיסמה' : 'הזן סיסמה...'}
                autoComplete="current-password"
                autoFocus={!settings.biometricCredential}
              />
              <button
                type="button"
                onClick={() => setShowPin((s) => !s)}
                aria-label={showPin ? 'הסתר סיסמה' : 'הצג סיסמה'}
                style={{
                  position: 'absolute',
                  left: 10,
                  border: 'none',
                  background: 'transparent',
                  padding: 6,
                  color: 'var(--ink-muted)',
                }}
              >
                {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {isFirstSetup ? (
            <>
              <div className="field">
                <label htmlFor="pin-confirm">אישור סיסמה:</label>
                <input
                  id="pin-confirm"
                  type={showPin ? 'text' : 'password'}
                  className="input"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="הקלד שוב לאישור"
                />
              </div>
              {biometricAvailable ? (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={enableBiometricOnSetup}
                    onChange={(e) => setEnableBiometricOnSetup(e.target.checked)}
                  />
                  <span>הפעל גם פתיחה בטביעת אצבע / זיהוי פנים במכשיר זה</span>
                </label>
              ) : null}
            </>
          ) : null}

          {error ? (
            <div className="pill-badge pill-danger" style={{ borderRadius: 10, padding: '8px 12px' }}>
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy}
            style={{ width: '100%', minHeight: 48 }}
          >
            {isFirstSetup ? <CheckCircle2 size={18} /> : <Lock size={18} />}
            <span>{isFirstSetup ? 'שמור והיכנס לאפליקציה' : 'כניסה'}</span>
          </button>
        </form>

        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
          הגנה כיתתית פעילה: ניתוק ונעילה אוטומטית אחרי {settings.autoLockMinutes} דקות ללא פעילות, ונעילת דרייב לחשבון הבעלים בלבד.
        </div>
      </div>
    </div>
  );
};
