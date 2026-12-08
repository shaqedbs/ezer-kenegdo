import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Clock,
  FolderOpen,
  LogOut,
  Settings,
  Sparkles,
  Tv,
  Wifi,
} from 'lucide-react';
import type { AppSettings, MaterialDocument } from './types/material';
import { DEFAULT_SETTINGS, createDemoMaterial } from './core/defaults';
import { getGoogleSession, revokeGoogleSession } from './services/googleAuth';
import { LockScreen } from './components/LockScreen';
import { QuickCreateStudio } from './components/QuickCreateStudio';
import { DafKesherBundleStudio } from './components/DafKesherBundleStudio';
import { SubstituteStudio } from './components/SubstituteStudio';
import { LibraryView } from './components/LibraryView';
import { SettingsAndSetup } from './components/SettingsAndSetup';
import { MaterialPreviewAndEditor } from './components/MaterialPreviewAndEditor';
import { InteractiveQuizPlayer } from './components/InteractiveQuizPlayer';
import { InteractiveEscapeRoom } from './components/InteractiveEscapeRoom';
import { AppDialog } from './components/AppDialog';
import { ErrorBoundary } from './components/ErrorBoundary';

type NavTab =
  | 'create'
  | 'daf_kesher'
  | 'substitute'
  | 'library'
  | 'settings';

const SETTINGS_STORAGE_KEY = 'ezer_kenegdo_settings_v1';
const LIBRARY_STORAGE_KEY = 'ezer_kenegdo_library_v1';
const UNLOCK_SESSION_KEY = 'ezer_kenegdo_unlocked_at';

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInitialUnlockState(settings: AppSettings): boolean {
  if (!settings.pinHash || !settings.pinSalt) return false;
  try {
    const raw = sessionStorage.getItem(UNLOCK_SESSION_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    const maxMs = Math.max(1, settings.autoLockMinutes) * 60 * 1000;
    return Date.now() - ts < maxMs;
  } catch {
    return false;
  }
}

function loadStoredLibrary(): MaterialDocument[] {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) {
      return [
        createDemoMaterial('worksheet'),
        createDemoMaterial('daf_kesher_bundle'),
        createDemoMaterial('escape_room_digital'),
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(loadStoredSettings);
  const [library, setLibrary] = useState<MaterialDocument[]>(loadStoredLibrary);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    loadInitialUnlockState(loadStoredSettings()),
  );
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('create');
  const [activeDoc, setActiveDoc] = useState<MaterialDocument | null>(null);
  const [extraLevels, setExtraLevels] = useState<MaterialDocument[]>([]);
  const [projectorDoc, setProjectorDoc] = useState<MaterialDocument | null>(
    null,
  );
  const [idleRemainingSec, setIdleRemainingSec] = useState(
    settings.autoLockMinutes * 60,
  );

  const lastActivityRef = useRef<number>(Date.now());
  const stateRef = useRef({
    activeTab,
    activeDoc,
    projectorDoc,
    exitDialogOpen,
  });
  stateRef.current = { activeTab, activeDoc, projectorDoc, exitDialogOpen };

  const saveSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const saveLibrary = useCallback((next: MaterialDocument[]) => {
    setLibrary(next);
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const upsertLibraryDoc = useCallback((doc: MaterialDocument) => {
    setLibrary((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      const next = exists
        ? prev.map((d) => (d.id === doc.id ? doc : d))
        : [doc, ...prev];
      try {
        localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleQuickLock = useCallback(async (reason?: string) => {
    try {
      sessionStorage.removeItem(UNLOCK_SESSION_KEY);
    } catch {
      // ignore
    }
    await revokeGoogleSession();
    setExitDialogOpen(false);
    setProjectorDoc(null);
    setIsUnlocked(false);
    setLockReason(reason);
  }, []);

  // Android / Mobile Back Button Navigation & Exit Confirmation Guard
  useEffect(() => {
    if (!isUnlocked) return;

    try {
      if (!window.history.state?.ezerActive) {
        window.history.replaceState({ ezerGuard: true }, '');
        window.history.pushState({ ezerActive: true }, '');
      }
    } catch {
      // ignore history errors
    }

    const onPopState = () => {
      // Immediately keep the app active in history so Android doesn't close it unprompted
      try {
        window.history.pushState({ ezerActive: true }, '');
      } catch {
        // ignore
      }

      const cur = stateRef.current;
      const openDialog = document.querySelector(
        'dialog[open]',
      ) as HTMLDialogElement | null;
      if (cur.exitDialogOpen) {
        setExitDialogOpen(false);
      } else if (openDialog) {
        openDialog.close();
      } else if (cur.projectorDoc) {
        setProjectorDoc(null);
      } else if (cur.activeDoc) {
        setActiveDoc(null);
      } else if (cur.activeTab !== 'create') {
        setActiveTab('create');
      } else {
        setExitDialogOpen(true);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isUnlocked]);

  // 15-minute (or configured) Classroom Auto-Lock Idle Watcher
  useEffect(() => {
    if (!isUnlocked) return;

    const resetActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      try {
        sessionStorage.setItem(UNLOCK_SESSION_KEY, String(now));
      } catch {
        // ignore
      }
    };

    const events = [
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
      'mousemove',
    ] as const;

    events.forEach((ev) =>
      window.addEventListener(ev, resetActivity, { passive: true }),
    );

    const intervalId = window.setInterval(() => {
      // Do not auto-lock while actively projecting a class quiz/escape room
      if (projectorDoc) {
        resetActivity();
        return;
      }
      const timeoutSec = Math.max(1, settings.autoLockMinutes) * 60;
      const elapsedSec = Math.floor(
        (Date.now() - lastActivityRef.current) / 1000,
      );
      const left = Math.max(0, timeoutSec - elapsedSec);
      setIdleRemainingSec(left);

      if (left <= 0) {
        handleQuickLock(
          `המערכת ננעלה אוטומטית לאחר ${settings.autoLockMinutes} דקות ללא פעילות לשמירה על פרטיותך בכיתה.`,
        );
      }
    }, 5000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
      window.clearInterval(intervalId);
    };
  }, [isUnlocked, settings.autoLockMinutes, projectorDoc, handleQuickLock]);

  if (!isUnlocked) {
    return (
      <LockScreen
        settings={settings}
        reasonMessage={lockReason}
        onUnlock={() => {
          const now = Date.now();
          lastActivityRef.current = now;
          try {
            sessionStorage.setItem(UNLOCK_SESSION_KEY, String(now));
          } catch {
            // ignore
          }
          setIdleRemainingSec(settings.autoLockMinutes * 60);
          setLockReason(undefined);
          setIsUnlocked(true);
        }}
        onSaveSecuritySetup={(patch) => saveSettings({ ...settings, ...patch })}
      />
    );
  }

  // Fullscreen Classroom Projector Mode (isolated from teacher settings & Drive)
  if (projectorDoc) {
    if (
      projectorDoc.materialType === 'escape_room_digital' ||
      projectorDoc.materialType === 'escape_room_print'
    ) {
      return (
        <InteractiveEscapeRoom
          doc={projectorDoc}
          onExitProjector={() => setProjectorDoc(null)}
        />
      );
    }
    return (
      <InteractiveQuizPlayer
        doc={projectorDoc}
        onExitProjector={() => setProjectorDoc(null)}
      />
    );
  }

  const handleCreated = (
    doc: MaterialDocument,
    levels?: MaterialDocument[],
  ) => {
    upsertLibraryDoc(doc);
    if (levels?.length) {
      levels.forEach((lv) => upsertLibraryDoc(lv));
      setExtraLevels([doc, ...levels]);
    } else {
      setExtraLevels([]);
    }
    setActiveDoc(doc);
  };

  const googleSession = getGoogleSession();
  const idleMinutesLeft = Math.ceil(idleRemainingSec / 60);

  return (
    <div className="app-shell">
      {/* Top Sticky Header */}
      <header className="app-header no-print">
        <div className="header-brand">
          <img
            src={`${import.meta.env.BASE_URL}logo-orot-rashi.png`}
            alt="אורות רש״י"
            className="header-logo"
          />
          <div className="header-title-wrap">
            <span className="header-title">עזר כנגדו</span>
            <span className="header-subtitle">
              {settings.schoolName} • שנה פעילה: {settings.activeYearName}
            </span>
          </div>
        </div>

        <div className="header-actions">
          <span
            className={`pill-badge ${googleSession.connected ? 'pill-ok' : ''}`}
            title="מצב חיבור ל-Google Drive"
          >
            <Wifi size={14} />
            <span>
              {googleSession.connected
                ? 'מחובר לדרייב'
                : 'מצב מקומי'}
            </span>
          </span>

          {idleRemainingSec <= 120 ? (
            <span className="pill-badge pill-warn">
              ניתוק בעוד {idleMinutesLeft} דק׳
            </span>
          ) : null}

          {activeDoc &&
          (activeDoc.materialType === 'quiz' ||
            activeDoc.materialType === 'escape_room_digital' ||
            activeDoc.materialType === 'escape_room_print') ? (
            <button
              type="button"
              className="btn btn-sm btn-gold"
              onClick={() => setProjectorDoc(activeDoc)}
            >
              <Tv size={16} />
              <span>מצב הקרנה</span>
            </button>
          ) : null}

          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => handleQuickLock('המערכת ננעלה על ידך ביציאה מהירה.')}
            title="נעילה מיידית וניתוק Google במחשב הכיתתי"
          >
            <LogOut size={16} />
            <span>יציאה מהירה</span>
          </button>
        </div>
      </header>

      {/* Desktop Right-Side RTL Navigation Rail */}
      <aside className="app-rail no-print" aria-label="ניווט ראשי">
        <button
          type="button"
          className={`rail-btn ${activeTab === 'create' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('create');
            setActiveDoc(null);
          }}
        >
          <Sparkles size={19} />
          <span>יצירה מהירה</span>
        </button>

        <button
          type="button"
          className={`rail-btn ${activeTab === 'daf_kesher' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('daf_kesher');
            setActiveDoc(null);
          }}
        >
          <BookOpenCheck size={19} />
          <span>דף קשר + מבדק</span>
        </button>

        <button
          type="button"
          className={`rail-btn ${activeTab === 'substitute' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('substitute');
            setActiveDoc(null);
          }}
        >
          <Clock size={19} />
          <span>מילוי מקום חכם</span>
        </button>

        <button
          type="button"
          className={`rail-btn ${activeTab === 'library' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('library');
            setActiveDoc(null);
          }}
        >
          <FolderOpen size={19} />
          <span>הספרייה שלי ({library.length})</span>
        </button>

        <div className="rail-divider" />

        <button
          type="button"
          className={`rail-btn ${activeTab === 'settings' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('settings');
            setActiveDoc(null);
          }}
        >
          <Settings size={19} />
          <span>הגדרות וחיבורים</span>
        </button>

        <div className="rail-footer-card">
          <strong>שומר גניזה פעיל ✓</strong>
          <span>ללא פסוקים שלמים • ה׳ ואלקים בלבד</span>
          <span style={{ opacity: 0.8 }}>
            ניתוק אוטומטי: {settings.autoLockMinutes} דק׳
          </span>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="app-main">
        <ErrorBoundary onReset={() => setActiveDoc(null)}>
        {activeDoc ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="no-print"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setActiveDoc(null)}
              >
                ← חזרה למסך הקודם
              </button>

              {extraLevels.length > 1 ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {extraLevels.map((lv) => (
                    <button
                      key={lv.id}
                      type="button"
                      className={`pill-chip ${activeDoc.id === lv.id ? 'selected-gold' : ''}`}
                      onClick={() => setActiveDoc(lv)}
                    >
                      {lv.difficulty === 'basic'
                        ? 'רמה בסיסית'
                        : lv.difficulty === 'challenge'
                          ? 'רמת אתגר'
                          : 'רמה רגילה'}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <MaterialPreviewAndEditor
              doc={activeDoc}
              settings={settings}
              onUpdateDoc={(updated) => {
                setActiveDoc(updated);
                upsertLibraryDoc(updated);
              }}
              onSaveToLibrary={upsertLibraryDoc}
              onOpenProjector={(docToProject) => setProjectorDoc(docToProject)}
            />
          </div>
        ) : null}

        {!activeDoc && activeTab === 'create' ? (
          <QuickCreateStudio settings={settings} onCreated={handleCreated} />
        ) : null}

        {!activeDoc && activeTab === 'daf_kesher' ? (
          <DafKesherBundleStudio
            settings={settings}
            onCreated={handleCreated}
          />
        ) : null}

        {!activeDoc && activeTab === 'substitute' ? (
          <SubstituteStudio settings={settings} onCreated={handleCreated} />
        ) : null}

        {!activeDoc && activeTab === 'library' ? (
          <LibraryView
            items={library}
            settings={settings}
            onOpenDoc={(d) => {
              setExtraLevels([]);
              setActiveDoc(d);
            }}
            onDuplicateDoc={(d) => {
              const copy: MaterialDocument = {
                ...d,
                id: `mat-${Date.now()}`,
                title: `${d.title} (עותק)`,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              upsertLibraryDoc(copy);
              setActiveDoc(copy);
            }}
            onToggleFavorite={(id) =>
              saveLibrary(
                library.map((item) =>
                  item.id === id ? { ...item, favorite: !item.favorite } : item,
                ),
              )
            }
            onDeleteDoc={(id) =>
              saveLibrary(library.filter((item) => item.id !== id))
            }
            onReplaceAllItems={saveLibrary}
          />
        ) : null}

        {!activeDoc && activeTab === 'settings' ? (
          <SettingsAndSetup
            settings={settings}
            onUpdateSettings={saveSettings}
          />
        ) : null}
        </ErrorBoundary>
      </main>

      {/* Mobile Bottom 5-Tab Navigation Bar */}
      <nav className="mobile-bottom-nav no-print" aria-label="ניווט תחתון">
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'create' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('create');
            setActiveDoc(null);
          }}
        >
          <Sparkles size={19} />
          <span>יצירה</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'daf_kesher' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('daf_kesher');
            setActiveDoc(null);
          }}
        >
          <BookOpenCheck size={19} />
          <span>דף קשר</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'substitute' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('substitute');
            setActiveDoc(null);
          }}
        >
          <Clock size={19} />
          <span>מילוי מקום</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'library' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('library');
            setActiveDoc(null);
          }}
        >
          <FolderOpen size={19} />
          <span>ספרייה</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'settings' && !activeDoc ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('settings');
            setActiveDoc(null);
          }}
        >
          <Settings size={19} />
          <span>הגדרות</span>
        </button>
      </nav>

      {/* Exit Confirmation Dialog when pressing Back on the home screen */}
      <AppDialog
        open={exitDialogOpen}
        onClose={() => setExitDialogOpen(false)}
        title="יציאה מהאפליקציה"
        footer={
          <>
            <button
              type="button"
              className="btn btn-primary"
              autoFocus
              onClick={() => setExitDialogOpen(false)}
            >
              הישאר באפליקציה
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() =>
                handleQuickLock('יצאת מהאפליקציה בצורה בטוחה.')
              }
            >
              נעל וצא
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          האם אתה בטוח שברצונך לצאת ולנעול את <strong>עזר כנגדו</strong>?
        </p>
      </AppDialog>
    </div>
  );
};

export default App;
