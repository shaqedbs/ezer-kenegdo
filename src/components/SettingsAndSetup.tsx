import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  FolderPlus,
  KeyRound,
  Lock,
  Mail,
  Plus,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AppSettings,
  EmailContact,
  GenderMode,
  NikudMode,
  StudentProfile,
} from '../types/material';
import {
  hashPin,
  isBiometricSupported,
  registerDeviceBiometric,
} from '../core/authCrypto';
import { testGeminiConnection } from '../services/geminiService';
import {
  getGoogleSession,
  revokeGoogleSession,
  signInWithGoogle,
} from '../services/googleAuth';
import { createNewSchoolYearStructure } from '../services/googleDrive';
import { getSuggestedSchoolYearLabel } from '../core/hebrewDate';

interface SettingsAndSetupProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export const SettingsAndSetup: React.FC<SettingsAndSetupProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [geminiTestMsg, setGeminiTestMsg] = useState('');
  const [geminiTestErr, setGeminiTestErr] = useState('');
  const [testingGemini, setTestingGemini] = useState(false);

  const [googleSess, setGoogleSess] = useState(getGoogleSession());
  const [googleMsg, setGoogleMsg] = useState('');
  const [googleErr, setGoogleErr] = useState('');

  const [newYearName, setNewYearName] = useState(
    getSuggestedSchoolYearLabel() === 'תשפז' ? 'תשפח' : getSuggestedSchoolYearLabel(),
  );
  const [creatingYear, setCreatingYear] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState('');

  const [bioSupported, setBioSupported] = useState(false);
  const [bioMsg, setBioMsg] = useState('');
  const [bioErr, setBioErr] = useState('');

  // Add contact form
  const [newContactLabel, setNewContactLabel] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');

  // Add student profile form
  const [newProfNick, setNewProfNick] = useState('');
  const [newProfGrade, setNewProfGrade] = useState('כיתה ד׳');
  const [newProfGender, setNewProfGender] = useState<GenderMode>('boys');

  useEffect(() => {
    isBiometricSupported().then(setBioSupported);
  }, []);

  const update = (patch: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...patch });
  };

  const handleTestGemini = async () => {
    setGeminiTestErr('');
    setGeminiTestMsg('');
    setTestingGemini(true);
    try {
      const reply = await testGeminiConnection(
        settings.geminiApiKey,
        settings.geminiModel,
      );
      setGeminiTestMsg(`חיבור Gemini פעיל ועובד! תשובת בדיקה: "${reply}"`);
    } catch (e) {
      setGeminiTestErr(e instanceof Error ? e.message : 'שגיאה בבדיקת המפתח');
    } finally {
      setTestingGemini(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleErr('');
    setGoogleMsg('');
    try {
      const sess = await signInWithGoogle(
        settings.googleClientId,
        settings.ownerEmail,
      );
      setGoogleSess(sess);
      setGoogleMsg(`מחובר בהצלחה לחשבון ${sess.email}!`);
    } catch (e) {
      setGoogleErr(e instanceof Error ? e.message : 'שגיאה בהתחברות Google');
    }
  };

  const handleGoogleSignOut = async () => {
    await revokeGoogleSession();
    setGoogleSess(getGoogleSession());
    setGoogleMsg('החיבור לדרייב ולמייל נותק.');
  };

  const handleCreateNewYear = async () => {
    if (!newYearName.trim()) return;
    setGoogleErr('');
    setGoogleMsg('');
    setCreatingYear(true);
    try {
      if (!getGoogleSession().connected) {
        await handleGoogleSignIn();
      }
      const res = await createNewSchoolYearStructure(
        settings.schoolRootFolderId,
        newYearName.trim(),
      );
      update({
        activeYearName: newYearName.trim(),
        activeYearFolderId: res.yearFolder.id,
        quickSaveFolders: [
          { id: 'class_b', label: 'כיתה ב', folderId: res.classBFolder.id },
          { id: 'class_d', label: 'כיתה ד', folderId: res.classDFolder.id },
          {
            id: 'daf_kesher_d',
            label: 'סיכום לדף קשר (ד)',
            folderId: res.dafKesherDFolder.id,
          },
          {
            id: 'halacha_d',
            label: 'הלכה (כיתה ד)',
            folderId: res.halachaDFolder.id,
          },
          {
            id: 'escape_d',
            label: 'חדרי בריחה (ד)',
            folderId: res.escapeDFolder.id,
          },
          {
            id: 'quiz_d',
            label: 'חידונים (כיתה ד)',
            folderId: res.quizDFolder.id,
          },
          {
            id: 'sub',
            label: 'שיעורים למילוי מקום',
            folderId: res.subFolder.id,
          },
          {
            id: 'general',
            label: `כללי (אורות רשי ${newYearName.trim()})`,
            folderId: res.yearFolder.id,
          },
        ],
      });
      setGoogleMsg(
        `נוצרה תיקיית "אורות רשי ${newYearName.trim()}" עם כל תתי-התיקיות והוגדרה כתיקייה הפעילה!`,
      );
    } catch (e) {
      setGoogleErr(e instanceof Error ? e.message : 'שגיאה ביצירת תיקיית שנה');
    } finally {
      setCreatingYear(false);
    }
  };

  const handleEnableBiometric = async () => {
    setBioErr('');
    setBioMsg('');
    try {
      const cred = await registerDeviceBiometric(
        settings.ownerEmail,
        settings.teacherName,
      );
      update({ biometricCredential: cred });
      setBioMsg(
        'זיהוי טביעת אצבע / פנים הופעל בהצלחה במכשיר זה! מעתה תוכל לפתוח את האפליקציה בנגיעה.',
      );
    } catch (e) {
      setBioErr(e instanceof Error ? e.message : 'לא ניתן להפעיל זיהוי ביומטרי.');
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) return;
    const { hash, salt } = await hashPin(newPin.trim());
    update({ pinHash: hash, pinSalt: salt });
    setNewPin('');
    setPinSavedMsg('קוד הגישה עודכן בהצלחה!');
  };

  const handleAddContact = () => {
    if (!newContactLabel.trim() || !newContactEmail.trim()) return;
    const next: EmailContact = {
      id: `contact-${Date.now()}`,
      label: newContactLabel.trim(),
      email: newContactEmail.trim(),
    };
    update({ emailContacts: [...settings.emailContacts, next] });
    setNewContactLabel('');
    setNewContactEmail('');
  };

  const handleAddStudentProfile = () => {
    if (!newProfNick.trim()) return;
    const next: StudentProfile = {
      id: `prof-${Date.now()}`,
      nickname: newProfNick.trim(),
      context: 'individual',
      gradeLabel: newProfGrade,
      gender: newProfGender,
      nikud: 'full' as NikudMode,
      simpleHebrew: true,
      fontSizePt: 14,
      notes: '',
    };
    update({ studentProfiles: [...settings.studentProfiles, next] });
    setNewProfNick('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Gemini AI Key & Cost-free Setup */}
      <section className="surface-card">
        <h2 className="section-heading">
          <KeyRound size={20} />
          <span>שלב 1: מנוע ה-AI (Gemini API — בחינם 0 ₪!)</span>
        </h2>

        <div
          style={{
            background: 'var(--accent-gold-soft)',
            border: '1px solid var(--accent-gold)',
            borderRadius: 12,
            padding: 14,
            fontSize: '0.9rem',
            marginBottom: 14,
          }}
        >
          <strong>איך משיגים מפתח חינמי ב-60 שניות (בלי כרטיס אשראי):</strong>
          <ol style={{ margin: '6px 0 0', paddingInlineStart: 20 }}>
            <li>
              היכנס עם חשבון Google שלך ל־{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
              >
                Google AI Studio (aistudio.google.com/apikey)
              </a>
              .
            </li>
            <li>לחץ על <strong>Create API key</strong> והעתק את המפתח.</li>
            <li>הדבק את המפתח כאן ולחץ "בדוק חיבור".</li>
          </ol>
          <div style={{ marginTop: 8, color: 'var(--ink-muted)' }}>
            טיפ למנוי Google AI Pro שלך: תוכל לבחור את המסלול החינמי (<code>Gemini 4 Hydrogen</code> / <code>Gemini 3.8 Flash</code>) ב־0 ₪, או לתבוע את הטבת הקרדיט החודשית ($10 בחודש) בתפריט AI Studio.
          </div>
        </div>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label htmlFor="gemini-key-in">מפתח Gemini API:</label>
            <input
              id="gemini-key-in"
              type="password"
              dir="ltr"
              className="input"
              value={settings.geminiApiKey}
              onChange={(e) => update({ geminiApiKey: e.target.value })}
              placeholder="AIza..."
            />
          </div>
          <div className="field">
            <label htmlFor="gemini-model-sel">מודל AI:</label>
            <select
              id="gemini-model-sel"
              className="select"
              value={settings.geminiModel}
              onChange={(e) =>
                update({
                  geminiModel: e.target.value as AppSettings['geminiModel'],
                })
              }
            >
              <option value="gemini-4-hydrogen">
                Gemini 4 Hydrogen (מומלץ — מסלול חינמי)
              </option>
              <option value="gemini-3.8-flash">
                Gemini 3.8 Flash (מהיר — מסלול חינמי)
              </option>
              <option value="gemini-3.5-flash-lite">
                Gemini 3.5 Flash-Lite (קליל ומהיר)
              </option>
              <option value="gemini-4-neon">
                Gemini 4 Neon (למכסת Pro בתשלום/קרדיטים)
              </option>
            </select>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleTestGemini}
          disabled={testingGemini}
        >
          {testingGemini ? 'בודק חיבור...' : 'בדוק חיבור ל-Gemini'}
        </button>
        {geminiTestMsg ? (
          <div className="pill-badge pill-ok" style={{ marginTop: 10 }}>
            {geminiTestMsg}
          </div>
        ) : null}
        {geminiTestErr ? (
          <div className="pill-badge pill-danger" style={{ marginTop: 10 }}>
            {geminiTestErr}
          </div>
        ) : null}
      </section>

      {/* 2. Google Drive & Gmail Connection */}
      <section className="surface-card">
        <h2 className="section-heading">
          <UserCheck size={20} />
          <span>שלב 2: חיבור ישיר ל-Google Drive ולמייל שלך</span>
        </h2>

        <div
          style={{
            background: 'var(--bg-subtle)',
            borderRadius: 12,
            padding: 14,
            fontSize: '0.88rem',
            marginBottom: 14,
          }}
        >
          <strong>הגדרה חד-פעמית ב-Google Cloud Console (חינם לגמרי):</strong>
          <ol style={{ margin: '6px 0 0', paddingInlineStart: 20 }}>
            <li>
              פתח פרויקט חדש ב־{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
              >
                Google Cloud Console
              </a>{' '}
              והפעל את <strong>Google Drive API</strong> ו־<strong>Gmail API</strong>.
            </li>
            <li>
              ב־OAuth consent screen הגדר אפליקציה במצב Testing והוסף את המייל שלך (<code>{settings.ownerEmail}</code>) כ-Test user.
            </li>
            <li>
              צור <strong>OAuth 2.0 Client ID</strong> מסוג <strong>Web application</strong>, והוסף תחת <em>Authorized JavaScript origins</em> את הכתובת:
              <br />
              <code dir="ltr">https://shaqedbs.github.io</code>
            </li>
            <li>העתק את ה-Client ID לכאן והתחבר.</li>
          </ol>
        </div>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>Google OAuth Client ID:</label>
            <input
              className="input"
              dir="ltr"
              value={settings.googleClientId}
              onChange={(e) => update({ googleClientId: e.target.value })}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
            />
          </div>
          <div className="field">
            <label>נעילת בעלים (רק חשבון Google זה יוכל להתחבר):</label>
            <input
              className="input"
              dir="ltr"
              value={settings.ownerEmail}
              onChange={(e) => update({ ownerEmail: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleGoogleSignIn}
          >
            {googleSess.connected
              ? `מחובר כעת: ${googleSess.email}`
              : 'התחבר עכשיו ל-Google Drive ו-Gmail'}
          </button>
          {googleSess.connected ? (
            <button
              type="button"
              className="btn"
              onClick={handleGoogleSignOut}
            >
              נתק חשבון Google
            </button>
          ) : null}
        </div>
        {googleMsg ? (
          <div className="pill-badge pill-ok" style={{ marginTop: 10 }}>
            {googleMsg}
          </div>
        ) : null}
        {googleErr ? (
          <div className="pill-badge pill-danger" style={{ marginTop: 10 }}>
            {googleErr}
          </div>
        ) : null}
      </section>

      {/* 3. Active School Year & Future Year Rollover */}
      <section className="surface-card">
        <h2 className="section-heading">
          <FolderPlus size={20} />
          <span>שנת לימודים פעילה ותיקיות בדרייב</span>
        </h2>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>שם השנה הפעילה (מוגדר כברירת מחדל):</label>
            <input
              className="input"
              value={settings.activeYearName}
              onChange={(e) => update({ activeYearName: e.target.value })}
            />
          </div>
          <div className="field">
            <label>מזהה תיקיית השנה בדרייב:</label>
            <input
              className="input"
              dir="ltr"
              value={settings.activeYearFolderId}
              onChange={(e) => update({ activeYearFolderId: e.target.value })}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: 10,
            flexWrap: 'wrap',
            padding: 12,
            borderRadius: 12,
            background: 'var(--bg-subtle)',
          }}
        >
          <div className="field" style={{ flex: 1, minWidth: 200 }}>
            <label>לשנה הבאה — פתיחת תיקיית שנה חדשה אוטומטית בדרייב:</label>
            <input
              className="input"
              value={newYearName}
              onChange={(e) => setNewYearName(e.target.value)}
              placeholder="למשל: תשפח"
            />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCreateNewYear}
            disabled={creatingYear}
          >
            <FolderPlus size={18} />
            <span>
              {creatingYear
                ? 'יוצר תיקיות בדרייב...'
                : `פתח תיקיית "אורות רשי ${newYearName}" ועדכן`}
            </span>
          </button>
        </div>
      </section>

      {/* 4. Security, PIN & Android Fingerprint/Face Biometric */}
      <section className="surface-card">
        <h2 className="section-heading">
          <Shield size={20} />
          <span>אבטחה, טביעת אצבע ונעילה אוטומטית בכיתה</span>
        </h2>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleEnableBiometric}
            disabled={!bioSupported}
          >
            <Fingerprint size={20} />
            <span>
              {settings.biometricCredential
                ? 'רשום מחדש טביעת אצבע / זיהוי פנים למכשיר זה'
                : 'הפעל כניסה מהירה בטביעת אצבע / זיהוי פנים'}
            </span>
          </button>

          {settings.biometricCredential ? (
            <span className="pill-badge pill-ok">
              <CheckCircle2 size={15} />
              <span>ביומטריה פעילה במכשיר זה</span>
            </span>
          ) : null}

          {!bioSupported ? (
            <span className="pill-badge">
              זיהוי ביומטרי זמין בדפדפן הטלפון (Android Chrome) או במחשב עם זיהוי ביומטרי.
            </span>
          ) : null}
        </div>

        {bioMsg ? (
          <div className="pill-badge pill-ok" style={{ marginBottom: 10 }}>
            {bioMsg}
          </div>
        ) : null}
        {bioErr ? (
          <div className="pill-badge pill-danger" style={{ marginBottom: 10 }}>
            {bioErr}
          </div>
        ) : null}

        <div className="form-grid">
          <form onSubmit={handleChangePin} className="field">
            <label>החלפת סיסמה / קוד כניסה:</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="password"
                className="input"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="לפחות 4 תווים"
              />
              <button type="submit" className="btn">
                <Lock size={16} />
                <span>עדכן</span>
              </button>
            </div>
            {pinSavedMsg ? (
              <span style={{ color: 'var(--ok)', fontSize: '0.84rem' }}>
                {pinSavedMsg}
              </span>
            ) : null}
          </form>

          <div className="field">
            <label>נעילה אוטומטית בחוסר פעילות (מחשב כיתה):</label>
            <select
              className="select"
              value={settings.autoLockMinutes}
              onChange={(e) =>
                update({ autoLockMinutes: Number(e.target.value) })
              }
            >
              <option value={5}>5 דקות</option>
              <option value={10}>10 דקות</option>
              <option value={15}>15 דקות (ברירת מחדל)</option>
              <option value={30}>30 דקות</option>
            </select>
          </div>
        </div>
      </section>

      {/* 5. Saved Email Contacts & Individual Student Profiles */}
      <section className="surface-card">
        <h2 className="section-heading">
          <Mail size={20} />
          <span>אנשי קשר קבועים למייל ופרופילי פרטני</span>
        </h2>

        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          {settings.emailContacts.map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <input
                className="input"
                style={{ flex: 1, minWidth: 140 }}
                value={c.label}
                onChange={(e) =>
                  update({
                    emailContacts: settings.emailContacts.map((x) =>
                      x.id === c.id ? { ...x, label: e.target.value } : x,
                    ),
                  })
                }
              />
              <input
                className="input"
                dir="ltr"
                style={{ flex: 2, minWidth: 180 }}
                value={c.email}
                placeholder="הזן כתובת מייל..."
                onChange={(e) =>
                  update({
                    emailContacts: settings.emailContacts.map((x) =>
                      x.id === c.id ? { ...x, email: e.target.value } : x,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  update({
                    emailContacts: settings.emailContacts.filter(
                      (x) => x.id !== c.id,
                    ),
                  })
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 130 }}
              value={newContactLabel}
              onChange={(e) => setNewContactLabel(e.target.value)}
              placeholder="שם (למשל: מורה מקבילה)"
            />
            <input
              className="input"
              dir="ltr"
              style={{ flex: 2, minWidth: 170 }}
              value={newContactEmail}
              onChange={(e) => setNewContactEmail(e.target.value)}
              placeholder="כתובת מייל"
            />
            <button type="button" className="btn btn-sm" onClick={handleAddContact}>
              <Plus size={16} />
              <span>הוסף נמען</span>
            </button>
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '16px 0' }} />

        <div className="field">
          <label>פרופילי פרטני / קבוצות שמורים (ללא שמות אמיתיים):</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {settings.studentProfiles.map((sp) => (
              <span key={sp.id} className="pill-badge">
                {sp.nickname} ({sp.gradeLabel})
                <button
                  type="button"
                  onClick={() =>
                    update({
                      studentProfiles: settings.studentProfiles.filter(
                        (p) => p.id !== sp.id,
                      ),
                    })
                  }
                  style={{ border: 'none', background: 'transparent', padding: 2 }}
                  aria-label="הסר פרופיל"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <input
              className="input"
              style={{ flex: 2, minWidth: 160 }}
              value={newProfNick}
              onChange={(e) => setNewProfNick(e.target.value)}
              placeholder="כינוי אנונימי (למשל: תלמיד ג׳ - חיזוק)"
            />
            <input
              className="input"
              style={{ flex: 1, minWidth: 110 }}
              value={newProfGrade}
              onChange={(e) => setNewProfGrade(e.target.value)}
            />
            <select
              className="select"
              style={{ width: 'auto' }}
              value={newProfGender}
              onChange={(e) => setNewProfGender(e.target.value as GenderMode)}
            >
              <option value="boys">בנים</option>
              <option value="girls">בנות</option>
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleAddStudentProfile}
            >
              <Plus size={16} />
              <span>הוסף פרופיל</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
