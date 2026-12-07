import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  FolderOpen,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  MaterialDocument,
  MaterialType,
} from '../types/material';
import { formatHebrewDate } from '../core/hebrewDate';
import { getGoogleSession, signInWithGoogle } from '../services/googleAuth';
import { loadDataFromDrive, syncDataToDrive } from '../services/googleDrive';
import { AppDialog } from './AppDialog';

interface LibraryViewProps {
  items: MaterialDocument[];
  settings: AppSettings;
  onOpenDoc: (doc: MaterialDocument) => void;
  onDuplicateDoc: (doc: MaterialDocument) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteDoc: (id: string) => void;
  onReplaceAllItems: (items: MaterialDocument[]) => void;
}

const TYPE_LABELS: Record<MaterialType, string> = {
  worksheet: 'דף עבודה',
  daf_kesher_bundle: 'דף קשר + מבדק',
  summary: 'סיכום',
  wordsearch: 'תפזורת',
  crossword: 'תשבץ',
  quiz: 'חידון',
  escape_room_digital: 'חדר בריחה דיגיטלי',
  escape_room_print: 'חדר בריחה מודפס',
  games_cards: 'משחק / כרטיסיות',
  lesson_plan: 'מערך שיעור',
  life_skills: 'כישורי חיים',
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  items,
  settings,
  onOpenDoc,
  onDuplicateDoc,
  onToggleFavorite,
  onDeleteDoc,
  onReplaceAllItems,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncErr, setSyncErr] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MaterialDocument | null>(
    null,
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (onlyFavorites && !it.favorite) return false;
      if (typeFilter !== 'all' && it.materialType !== typeFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        it.gradeLabel.toLowerCase().includes(q)
      );
    });
  }, [items, query, typeFilter, onlyFavorites]);

  const handleSyncToDrive = async (direction: 'push' | 'pull') => {
    setSyncErr('');
    setSyncMsg('מתחבר ל-Google Drive...');
    try {
      const sess = getGoogleSession();
      if (!sess.connected) {
        await signInWithGoogle(settings.googleClientId, settings.ownerEmail);
      }
      if (direction === 'push') {
        await syncDataToDrive(
          settings.schoolRootFolderId,
          JSON.stringify({ updatedAt: new Date().toISOString(), items }),
        );
        setSyncMsg(
          `ספריית החומרים (${items.length} פריטים) סונכרנה לדרייב בהצלחה!`,
        );
      } else {
        const raw = await loadDataFromDrive(settings.schoolRootFolderId);
        if (!raw) {
          setSyncMsg('לא נמצא גיבוי ספרייה קודם בדרייב.');
        } else {
          const parsed = JSON.parse(raw) as { items?: MaterialDocument[] };
          if (Array.isArray(parsed.items)) {
            onReplaceAllItems(parsed.items);
            setSyncMsg(`נטענו ${parsed.items.length} פריטים מהסנכרון בדרייב!`);
          }
        }
      }
    } catch (e) {
      setSyncErr(e instanceof Error ? e.message : 'שגיאה בסנכרון מול דרייב');
      setSyncMsg('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="surface-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <h2 className="section-heading" style={{ margin: 0 }}>
            <FolderOpen size={20} />
            <span>הספרייה האישית שלי ({items.length})</span>
          </h2>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleSyncToDrive('push')}
            >
              <Cloud size={15} />
              <span>גבה לדרייב (בין פלאפון למחשב)</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleSyncToDrive('pull')}
            >
              <Cloud size={15} />
              <span>טען מדרייב</span>
            </button>
          </div>
        </div>

        {syncMsg ? (
          <div className="pill-badge pill-ok" style={{ marginBottom: 10 }}>
            {syncMsg}
          </div>
        ) : null}
        {syncErr ? (
          <div className="pill-badge pill-danger" style={{ marginBottom: 10 }}>
            {syncErr}
          </div>
        ) : null}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="lib-search">חיפוש לפי נושא או כיתה:</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="lib-search"
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="הקלד מילת חיפוש..."
              />
              <Search
                size={16}
                style={{ position: 'absolute', left: 12, color: 'var(--ink-muted)' }}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="lib-filter">סינון לפי סוג:</label>
            <select
              id="lib-filter"
              className="select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">כל הסוגים</option>
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className={`pill-chip ${onlyFavorites ? 'selected-gold' : ''}`}
              onClick={() => setOnlyFavorites((f) => !f)}
            >
              <Star size={15} />
              <span>מועדפים בלבד</span>
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
          אין עדיין פריטים תואמים בספרייה. צור תוצר חדש או לחץ "טען מדרייב".
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 12,
          }}
        >
          {filtered.map((item) => (
            <div
              key={item.id}
              className="surface-card"
              style={{
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="pill-badge">
                  {TYPE_LABELS[item.materialType]} • {item.gradeLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(item.id)}
                  aria-label="סמן כמועדף"
                  style={{ border: 'none', background: 'transparent', padding: 4 }}
                >
                  <Star
                    size={18}
                    fill={item.favorite ? '#D4A037' : 'none'}
                    color={item.favorite ? '#B8862D' : '#94a3b8'}
                  />
                </button>
              </div>

              <strong style={{ fontSize: '1.02rem', color: 'var(--ink-primary)' }}>
                {item.title}
              </strong>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                {item.subtitle}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {item.hebrewDateStr || formatHebrewDate(new Date(item.updatedAt))} •{' '}
                {item.gender === 'boys' ? 'בנים' : 'בנות'}
              </div>

              <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => onOpenDoc(item)}
                >
                  פתח וערוך
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="שכפל לשנה הבאה / עותק חדש"
                  onClick={() => onDuplicateDoc(item)}
                >
                  <Copy size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="מחק"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 size={15} color="#b91c1c" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AppDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="מחיקת תוצר מהספרייה"
        footer={
          <>
            <button
              type="button"
              className="btn"
              autoFocus
              onClick={() => setDeleteTarget(null)}
            >
              ביטול
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (deleteTarget) onDeleteDoc(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              מחק לצמיתות
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          האם למחוק את <strong>{deleteTarget?.title}</strong> מהספרייה המקומית?
          (קבצים שכבר שמרת ב-Google Drive אינם נמחקים).
        </p>
      </AppDialog>
    </div>
  );
};
