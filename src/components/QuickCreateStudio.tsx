import React, { useState } from 'react';
import {
  Camera,
  FolderOpen,
  Sparkles,
  Wand2,
  BookOpen,
} from 'lucide-react';
import type {
  AppSettings,
  GameSubType,
  GenderMode,
  MaterialDocument,
  MaterialType,
  NikudMode,
  SubjectType,
  TargetPagesMode,
  TeachingContext,
} from '../types/material';
import { getDefaultTargetPages } from '../core/a4Fit';
import {
  createDemoMaterial,
  DRIVE_SOURCE_SHORTCUTS,
} from '../core/defaults';
import {
  generateDifferentiatedLevels,
  generateMaterialWithGemini,
  getNikudDefaultForContext,
} from '../services/geminiService';
import { getGoogleSession, signInWithGoogle } from '../services/googleAuth';
import {
  listDriveFolder,
  readDriveSourceContent,
  type DriveItem,
} from '../services/googleDrive';
import { AppDialog } from './AppDialog';

interface QuickCreateStudioProps {
  settings: AppSettings;
  onCreated: (doc: MaterialDocument, extraLevels?: MaterialDocument[]) => void;
}

const MATERIAL_TYPES: Array<{
  type: MaterialType;
  title: string;
  desc: string;
}> = [
  { type: 'worksheet', title: 'דף עבודה', desc: 'תרמילון, רב-ברירה ושאלות פתוחות' },
  { type: 'summary', title: 'סיכום מסודר', desc: 'נקודות, מושגים ושאלות חזרה' },
  { type: 'quiz', title: 'חידון כיתה', desc: 'רב-ברירה להדפסה ולהקרנה על הלוח' },
  { type: 'wordsearch', title: 'תפזורת מילים', desc: 'טבלת אותיות אמיתית + בונוס' },
  { type: 'crossword', title: 'תשבץ חכם', desc: 'הגדרות מאוזן ומאונך RTL מלא' },
  {
    type: 'escape_room_digital',
    title: 'חדר בריחה דיגיטלי',
    desc: 'משחק אינטראקטיבי עם מנעולים ורמזים',
  },
  {
    type: 'escape_room_print',
    title: 'חדר בריחה מודפס',
    desc: 'תחנות להדפסה + דרכון בלש לכיתה',
  },
  {
    type: 'games_cards',
    title: 'משחקים וכרטיסיות',
    desc: 'בינגו, זיכרון, דומינו או "מי אני?"',
  },
  {
    type: 'life_skills',
    title: 'כישורי חיים / בירור',
    desc: 'תרחיש, שיח ערכי והחלטה טובה',
  },
];

export const QuickCreateStudio: React.FC<QuickCreateStudioProps> = ({
  settings,
  onCreated,
}) => {
  const [context, setContext] = useState<TeachingContext>('class_b');
  const [gradeLabel, setGradeLabel] = useState('כיתה ב׳');
  const [gender, setGender] = useState<GenderMode>('boys');
  const [nikud, setNikud] = useState<NikudMode>('full');
  const [materialType, setMaterialType] = useState<MaterialType>('worksheet');
  const [targetPages, setTargetPages] = useState<TargetPagesMode>(1);
  const [gameSubType, setGameSubType] = useState<GameSubType>('bingo');
  const [subject, setSubject] = useState<SubjectType>('parasha');
  const [customSubjectLabel, setCustomSubjectLabel] = useState('');
  const [topic, setTopic] = useState('');
  const [sourceMode, setSourceMode] = useState<
    'topic' | 'paste' | 'upload' | 'drive'
  >('topic');
  const [sourceText, setSourceText] = useState('');
  const [sourceAttachment, setSourceAttachment] = useState<{
    dataBase64: string;
    mimeType: string;
    fileName: string;
  } | null>(null);

  const [simpleHebrew, setSimpleHebrew] = useState(false);
  const [showChavruta, setShowChavruta] = useState(false);
  const [allThreeLevels, setAllThreeLevels] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Drive source picker modal
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveItems, setDriveItems] = useState<DriveItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);

  const applyContextPreset = (ctx: TeachingContext, grade: string) => {
    setContext(ctx);
    setGradeLabel(grade);
    setNikud(getNikudDefaultForContext(ctx, materialType));
    setSimpleHebrew(ctx === 'individual');
  };

  const handleSelectMaterialType = (mt: MaterialType) => {
    setMaterialType(mt);
    setNikud(getNikudDefaultForContext(context, mt));
    setTargetPages(getDefaultTargetPages(mt));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    setSourceAttachment({
      dataBase64: btoa(bin),
      mimeType: file.type || 'image/jpeg',
      fileName: file.name,
    });
  };

  const handleLoadDriveShortcut = async (
    fileId: string,
    mimeType: string,
    label: string,
  ) => {
    setDriveLoading(true);
    setError('');
    try {
      const sess = getGoogleSession();
      if (!sess.connected) {
        await signInWithGoogle(settings.googleClientId, settings.ownerEmail);
      }
      const res = await readDriveSourceContent(fileId, mimeType);
      if (res.kind === 'text' && res.text) {
        setSourceText(res.text.slice(0, 26000));
        setSourceAttachment(null);
      } else if (res.base64) {
        setSourceAttachment({
          dataBase64: res.base64,
          mimeType: res.mimeType,
          fileName: label,
        });
      }
      if (!topic.trim()) setTopic(label);
      setDriveModalOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'שגיאה בקריאת הקובץ מהדרייב.',
      );
    } finally {
      setDriveLoading(false);
    }
  };

  const handleBrowseActiveYear = async (folderId: string) => {
    setDriveLoading(true);
    try {
      const sess = getGoogleSession();
      if (!sess.connected) {
        await signInWithGoogle(settings.googleClientId, settings.ownerEmail);
      }
      const items = await listDriveFolder(folderId);
      setDriveItems(items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'שגיאה בטעינת רשימת הקבצים.',
      );
    } finally {
      setDriveLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!topic.trim() && !sourceText.trim() && !sourceAttachment) {
      setError('כתוב נושא קצר, הדבק טקסט, או בחר קובץ מקור.');
      return;
    }

    const req = {
      materialType,
      gameSubType: materialType === 'games_cards' ? gameSubType : undefined,
      context,
      gradeLabel,
      gender,
      nikud,
      subject,
      customSubjectLabel:
        subject === 'general' ? customSubjectLabel : undefined,
      topic: topic.trim() || sourceAttachment?.fileName || 'תוצר לימודי',
      sourceText: sourceText.trim() || undefined,
      sourceAttachment: sourceAttachment ?? undefined,
      simpleHebrew,
      showChavruta,
      targetPages,
    };

    setLoading(true);
    try {
      if (allThreeLevels) {
        const levels = await generateDifferentiatedLevels(
          req,
          settings.geminiApiKey,
          settings.geminiModel,
        );
        onCreated(levels.standard, [levels.basic, levels.challenge]);
      } else {
        const created = await generateMaterialWithGemini(
          req,
          settings.geminiApiKey,
          settings.geminiModel,
        );
        onCreated(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'אירעה שגיאה ביצירה.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemo = () => {
    const demo = createDemoMaterial(materialType);
    demo.gender = gender;
    demo.nikud = nikud;
    demo.gradeLabel = gradeLabel;
    demo.context = context;
    demo.printOptions.simpleHebrew = simpleHebrew;
    demo.printOptions.showChavruta = showChavruta;
    demo.printOptions.targetPages = targetPages;
    if (topic.trim()) {
      demo.title = `${topic.trim()} — ${gradeLabel}`;
    }
    onCreated(demo);
  };

  return (
    <form
      onSubmit={handleGenerate}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      {/* Step 1: Audience & Pedagogical Profile */}
      <section className="surface-card">
        <h2 className="section-heading">1. למי מיועד התוצר?</h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className={`pill-chip ${context === 'class_b' ? 'selected' : ''}`}
            onClick={() => applyContextPreset('class_b', 'כיתה ב׳')}
          >
            כיתה ב׳
          </button>
          <button
            type="button"
            className={`pill-chip ${context === 'class_d' ? 'selected' : ''}`}
            onClick={() => applyContextPreset('class_d', 'כיתה ד׳')}
          >
            כיתה ד׳
          </button>
          <button
            type="button"
            className={`pill-chip ${context === 'other_class' ? 'selected' : ''}`}
            onClick={() => applyContextPreset('other_class', 'כיתה ג׳')}
          >
            כיתה אחרת
          </button>
          <button
            type="button"
            className={`pill-chip ${context === 'small_group' ? 'selected' : ''}`}
            onClick={() => applyContextPreset('small_group', 'כיתה ד׳ (קבוצה)')}
          >
            קבוצה קטנה
          </button>
          <button
            type="button"
            className={`pill-chip ${context === 'individual' ? 'selected' : ''}`}
            onClick={() => applyContextPreset('individual', 'שיעור פרטני')}
          >
            תלמיד פרטני
          </button>

          {settings.studentProfiles.map((sp) => (
            <button
              key={sp.id}
              type="button"
              className="pill-chip"
              onClick={() => {
                setContext(sp.context);
                setGradeLabel(sp.gradeLabel);
                setGender(sp.gender);
                setNikud(sp.nikud);
                setSimpleHebrew(sp.simpleHebrew);
              }}
            >
              ★ {sp.nickname}
            </button>
          ))}
        </div>

        <div className="form-grid">
          <div className="field">
            <label>כיתה / תיאור מסגרת:</label>
            <input
              className="input"
              value={gradeLabel}
              onChange={(e) => setGradeLabel(e.target.value)}
            />
          </div>

          <div className="field">
            <label>מגדר (תמיד בנפרד — לעולם לא מעורב):</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`pill-chip ${gender === 'boys' ? 'selected' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setGender('boys')}
              >
                בנים בלבד
              </button>
              <button
                type="button"
                className={`pill-chip ${gender === 'girls' ? 'selected' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setGender('girls')}
              >
                בנות בלבד
              </button>
            </div>
          </div>

          <div className="field">
            <label>רמת ניקוד:</label>
            <select
              className="select"
              value={nikud}
              onChange={(e) => setNikud(e.target.value as NikudMode)}
            >
              <option value="full">ניקוד מלא (מומלץ ל־ב׳, מבדקים ומתקשים)</option>
              <option value="hard_words">ניקוד מילים קשות ושאלות (כיתה ד׳)</option>
              <option value="none">ללא ניקוד</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={showChavruta}
              onChange={(e) => setShowChavruta(e.target.checked)}
            />
            <span>הוסף שורת "שם החברותא"</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={simpleHebrew}
              onChange={(e) => setSimpleHebrew(e.target.checked)}
            />
            <span>עברית פשוטה ונגישה (מותאם למתקשים / עולים)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={allThreeLevels}
              onChange={(e) => setAllThreeLevels(e.target.checked)}
            />
            <span>הפק 3 רמות קושי במקביל (בסיסי + רגיל + אתגר)</span>
          </label>
        </div>
      </section>

      {/* Step 2: Material Type */}
      <section className="surface-card">
        <h2 className="section-heading">2. מה מכינים עכשיו?</h2>
        <div className="type-cards-grid">
          {MATERIAL_TYPES.map((mt) => (
            <button
              key={mt.type}
              type="button"
              className={`type-card ${materialType === mt.type ? 'selected' : ''}`}
              onClick={() => handleSelectMaterialType(mt.type)}
            >
              <span className="type-card-title">{mt.title}</span>
              <span className="type-card-desc">{mt.desc}</span>
            </button>
          ))}
        </div>

        {materialType === 'games_cards' ? (
          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(
              [
                ['bingo', 'לוחות בינגו (3×3)'],
                ['memory', 'כרטיסיות משחק זיכרון'],
                ['domino', 'שרשרת דומינו מושגים'],
                ['who_am_i', 'כרטיסיות "מי אני?"'],
              ] as const
            ).map(([sub, label]) => (
              <button
                key={sub}
                type="button"
                className={`pill-chip ${gameSubType === sub ? 'selected-gold' : ''}`}
                onClick={() => setGameSubType(sub)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              fontSize: '0.86rem',
              fontWeight: 700,
              color: 'var(--ink-primary)',
            }}
          >
            התאמה להדפסה (A4):
          </span>
          {(
            [
              [1, 'עמוד A4 אחד (ללא גלישה)'],
              [2, '2 עמודי A4 (מורחב)'],
              ['auto', 'אוטומטי (ערכה מרובת עמודים)'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={String(val)}
              type="button"
              className={`pill-chip ${targetPages === val ? 'selected' : ''}`}
              style={{ minHeight: 36, fontSize: '0.84rem' }}
              onClick={() => setTargetPages(val)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Step 3: Subject & Content Source */}
      <section className="surface-card">
        <h2 className="section-heading">3. מקצוע, נושא ומקור אמין</h2>

        <div className="form-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>מקצוע:</label>
            <select
              className="select"
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectType)}
            >
              <option value="torah">תורה</option>
              <option value="navi">נביא</option>
              <option value="halacha">הלכה</option>
              <option value="parasha">פרשת שבוע</option>
              <option value="life_skills">כישורי חיים</option>
              <option value="general">נושא כללי / מקצוע אחר</option>
            </select>
          </div>

          {subject === 'general' ? (
            <div className="field">
              <label>שם המקצוע:</label>
              <input
                className="input"
                value={customSubjectLabel}
                onChange={(e) => setCustomSubjectLabel(e.target.value)}
                placeholder="לדוגמה: שפה, חשבון, מדעים..."
              />
            </div>
          ) : null}

          <div className="field">
            <label>נושא השיעור / הפרשה / הפרק:</label>
            <input
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="לדוגמה: פרשת יתרו פרק י״ח, הלכות כיבוד הורים..."
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className={`pill-chip ${sourceMode === 'topic' ? 'selected' : ''}`}
            onClick={() => setSourceMode('topic')}
          >
            נושא חופשי
          </button>
          <button
            type="button"
            className={`pill-chip ${sourceMode === 'paste' ? 'selected' : ''}`}
            onClick={() => setSourceMode('paste')}
          >
            הדבקת טקסט מקור
          </button>
          <button
            type="button"
            className={`pill-chip ${sourceMode === 'upload' ? 'selected' : ''}`}
            onClick={() => setSourceMode('upload')}
          >
            <Camera size={15} />
            <span>צילום ספר / PDF</span>
          </button>
          <button
            type="button"
            className={`pill-chip ${sourceMode === 'drive' ? 'selected' : ''}`}
            onClick={() => {
              setSourceMode('drive');
              setDriveModalOpen(true);
            }}
          >
            <FolderOpen size={15} />
            <span>מקור מהדרייב (ושננתם / שמואל א׳)</span>
          </button>
        </div>

        {sourceMode === 'paste' || sourceText ? (
          <div className="field" style={{ marginBottom: 10 }}>
            <label>טקסט המקור (סעיפים/ביאור/סיכום — ציון מקורות יילקח רק מכאן):</label>
            <textarea
              className="textarea"
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="הדבק כאן טקסט מתוך ספר ההלכה, ושננתם, או סיכום..."
            />
          </div>
        ) : null}

        {sourceMode === 'upload' ? (
          <div className="field" style={{ marginBottom: 10 }}>
            <label>צלם עמוד מהספר או בחר קובץ PDF / תמונה:</label>
            <input
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              onChange={handleFileChange}
            />
            {sourceAttachment ? (
              <div className="pill-badge pill-ok">
                קובץ מצורף: {sourceAttachment.fileName}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div
            className="pill-badge pill-danger"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 10, marginBottom: 12 }}
          >
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ minWidth: 210, fontSize: '1rem' }}
            disabled={loading}
          >
            <Sparkles size={18} />
            <span>
              {loading
                ? 'מכין את התוצר ובודק שומר גניזה...'
                : allThreeLevels
                  ? 'צור 3 רמות קושי עכשיו'
                  : 'צור עכשיו'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-gold"
            onClick={handleLoadDemo}
            disabled={loading}
          >
            <Wand2 size={18} />
            <span>טען דוגמה מוכנה לצפייה ועריכה</span>
          </button>
        </div>
      </section>

      {/* Drive Source Picker Modal */}
      <AppDialog
        open={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        title="בחירת קובץ מקור מ-Google Drive"
      >
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
          בחר אחד מספרי המקור הקבועים שלך בדרייב (ושננתם / שמואל א׳) או סרוק קבצים מתיקיית {settings.activeYearName}:
        </p>

        <div style={{ display: 'grid', gap: 8 }}>
          {DRIVE_SOURCE_SHORTCUTS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              disabled={driveLoading}
              onClick={() =>
                handleLoadDriveShortcut(sc.fileId, sc.mimeType, sc.label)
              }
            >
              <BookOpen size={17} />
              <span>{sc.label}</span>
            </button>
          ))}
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={driveLoading}
            onClick={() => handleBrowseActiveYear(settings.activeYearFolderId)}
          >
            {driveLoading
              ? 'טוען קבצים מהדרייב...'
              : `סרוק קבצים מתיקיית ${settings.activeYearName}`}
          </button>
          {driveItems.length > 0 ? (
            <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
              {driveItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => {
                    if (item.mimeType === 'application/vnd.google-apps.folder') {
                      handleBrowseActiveYear(item.id);
                    } else {
                      handleLoadDriveShortcut(item.id, item.mimeType, item.name);
                    }
                  }}
                >
                  {item.mimeType === 'application/vnd.google-apps.folder'
                    ? '📁'
                    : '📄'}{' '}
                  {item.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </AppDialog>
    </form>
  );
};
