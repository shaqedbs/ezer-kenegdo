import React, { useState } from 'react';
import { BookOpenCheck, Copy, Sparkles, Wand2 } from 'lucide-react';
import type { AppSettings, MaterialDocument } from '../types/material';
import {
  createDemoMaterial,
  DRIVE_SOURCE_SHORTCUTS,
} from '../core/defaults';
import { generateMaterialWithGemini } from '../services/geminiService';
import { getGoogleSession, signInWithGoogle } from '../services/googleAuth';
import { readDriveSourceContent } from '../services/googleDrive';

interface DafKesherBundleStudioProps {
  settings: AppSettings;
  onCreated: (doc: MaterialDocument) => void;
}

export const DafKesherBundleStudio: React.FC<DafKesherBundleStudioProps> = ({
  settings,
  onCreated,
}) => {
  const [gradeTarget, setGradeTarget] = useState<'class_b' | 'class_d'>(
    'class_b',
  );
  const [parashaName, setParashaName] = useState('פרשת יתרו');
  const [studyRange, setStudyRange] = useState('מפרק י״ח פסוק א׳ עד פרק כ׳ פסוק י״ד');
  const [isNaviExam, setIsNaviExam] = useState(false);
  const [naviChapters, setNaviChapters] = useState('שמואל א׳ פרקים א׳–ד׳');
  const [customSource, setCustomSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const loadVesinantamFromDrive = async () => {
    setError('');
    setStatus('טוען את "ושננתם" מהדרייב...');
    try {
      const sess = getGoogleSession();
      if (!sess.connected) {
        await signInWithGoogle(settings.googleClientId, settings.ownerEmail);
      }
      const targetShortcut =
        gradeTarget === 'class_b'
          ? DRIVE_SOURCE_SHORTCUTS[0]
          : DRIVE_SOURCE_SHORTCUTS[1];
      const res = await readDriveSourceContent(
        targetShortcut.fileId,
        targetShortcut.mimeType,
      );
      if (res.text) {
        // Extract matching parasha snippet if found
        const cleanParasha = parashaName.replace(/^פרשת\s+/, '').trim();
        const idx = res.text.indexOf(cleanParasha);
        const excerpt =
          idx !== -1
            ? res.text.slice(Math.max(0, idx - 200), idx + 18000)
            : res.text.slice(0, 18000);
        setCustomSource(excerpt);
        setStatus(
          `נטען תוכן מתוך "${targetShortcut.label}" בהצלחה!`,
        );
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'שגיאה בטעינת ושננתם מהדרייב.',
      );
      setStatus('');
    }
  };

  const handleCreateBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const promptTopic =
        gradeTarget === 'class_b'
          ? `דף קשר ומבדק שבועי לכיתה ב׳ בנים: ${parashaName} (${studyRange}). הפק סיכום ב-3 כותרות משנה בשפה קלה וטבעית בניקוד מלא (ללא ציטוט פסוקים, רק ה' ואלקים) + בדיוק 10 שאלות ותשובות בסוגריים לדף הקשר שיהפכו למבדק רב-ברירה זהה מילה במילה.`
          : `דף קשר ומבדק שבועי לכיתה ד׳ בנים: ${parashaName} (${studyRange})${isNaviExam ? ` והפניה למבדק נביא על ${naviChapters}` : ' + 10 שאלות ותשובות זהות מילה במילה למבדק 6 רב-ברירה ו-4 פתוחות'}.`;

      const doc = await generateMaterialWithGemini(
        {
          materialType: 'daf_kesher_bundle',
          context: gradeTarget,
          gradeLabel: gradeTarget === 'class_b' ? 'כיתה ב׳' : 'כיתה ד׳',
          gender: 'boys',
          nikud: 'full',
          subject: isNaviExam ? 'navi' : 'parasha',
          topic: promptTopic,
          sourceText: customSource.trim() || undefined,
        },
        settings.geminiApiKey,
        settings.geminiModel,
      );

      onCreated(doc);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה ביצירת החבילה.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemoBundle = () => {
    const demo = createDemoMaterial('daf_kesher_bundle');
    demo.context = gradeTarget;
    demo.gradeLabel = gradeTarget === 'class_b' ? 'כיתה ב׳' : 'כיתה ד׳';
    if (demo.payload.type === 'daf_kesher_bundle') {
      demo.payload.gradeTarget = gradeTarget;
      demo.payload.parashaName = parashaName;
    }
    onCreated(demo);
  };

  const sampleWhatsapp = `שבוע טוב הורים יקרים! מצורף דף הקשר ל${parashaName} (${gradeTarget === 'class_b' ? 'כיתה ב׳' : 'כיתה ד׳'} בנים). מומלץ לחזור יחד עם הבן על הסיכום והשאלות לקראת המבדק ביום ראשון. בהצלחה ושבת שלום!`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={handleCreateBundle} className="surface-card">
        <h2 className="section-heading">
          <BookOpenCheck size={20} />
          <span>מחולל דף קשר + מבדק תואם 100% מילה במילה</span>
        </h2>
        <p style={{ margin: '0 0 14px', color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
          מפיק בבת אחת לפי התבנית הקבועה שלך: דף קשר עם ניקוד מלא ו־10 שאלות + מבדק תואם מילה במילה בסדר מעורבב עם מסיחים באורך אחיד.
        </p>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pill-chip ${gradeTarget === 'class_b' ? 'selected' : ''}`}
            onClick={() => {
              setGradeTarget('class_b');
              setIsNaviExam(false);
            }}
          >
            כיתה ב׳ בנים (חומש שמות — 10 שאלות רב-ברירה)
          </button>
          <button
            type="button"
            className={`pill-chip ${gradeTarget === 'class_d' ? 'selected' : ''}`}
            onClick={() => setGradeTarget('class_d')}
          >
            כיתה ד׳ בנים (חומש דברים / נביא)
          </button>
        </div>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>פרשת השבוע:</label>
            <input
              className="input"
              value={parashaName}
              onChange={(e) => setParashaName(e.target.value)}
            />
          </div>
          <div className="field">
            <label>טווח הלימוד השבוע:</label>
            <input
              className="input"
              value={studyRange}
              onChange={(e) => setStudyRange(e.target.value)}
            />
          </div>
        </div>

        {gradeTarget === 'class_d' ? (
          <div style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={isNaviExam}
                onChange={(e) => setIsNaviExam(e.target.checked)}
              />
              <span>המבדק השבוע הוא בנביא (במקום שאלות חומש בדף הקשר)</span>
            </label>
            {isNaviExam ? (
              <input
                className="input"
                style={{ maxWidth: 280 }}
                value={naviChapters}
                onChange={(e) => setNaviChapters(e.target.value)}
                placeholder="פרקי הנביא למבדק..."
              />
            ) : null}
          </div>
        ) : null}

        <div className="field" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <label>ביאור "ושננתם" / טקסט מקור (מומלץ לטעון מהדרייב לדיוק מוחלט):</label>
            <button
              type="button"
              className="btn btn-sm"
              onClick={loadVesinantamFromDrive}
            >
              טען אוטומטית מ"ושננתם" בדרייב
            </button>
          </div>
          <textarea
            className="textarea"
            value={customSource}
            onChange={(e) => setCustomSource(e.target.value)}
            placeholder='הדבק כאן את קטע "ושננתם" השבועי או טען מהדרייב בלחיצה למעלה...'
          />
        </div>

        {status ? <div className="pill-badge pill-ok" style={{ marginBottom: 10 }}>{status}</div> : null}
        {error ? <div className="pill-badge pill-danger" style={{ marginBottom: 10 }}>{error}</div> : null}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Sparkles size={18} />
            <span>{loading ? 'מפיק דף קשר + מבדק תואם...' : 'הפק דף קשר + מבדק עכשיו'}</span>
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleLoadDemoBundle}
          >
            <Wand2 size={18} />
            <span>טען דוגמה מוכנה (כיתה ב׳)</span>
          </button>
        </div>
      </form>

      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong>נוסח הודעת וואטסאפ להורים להעתקה מהירה:</strong>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => navigator.clipboard.writeText(sampleWhatsapp)}
          >
            <Copy size={15} />
            <span>העתק הודעה</span>
          </button>
        </div>
        <div style={{ background: 'var(--bg-subtle)', padding: 12, borderRadius: 10, fontSize: '0.92rem' }}>
          {sampleWhatsapp}
        </div>
      </div>
    </div>
  );
};
