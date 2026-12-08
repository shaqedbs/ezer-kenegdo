import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderUp,
  Mail,
  Maximize2,
  Play,
  Printer,
  RefreshCw,
  Share2,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  AppSettings,
  BorderStyle,
  CrosswordData,
  DafKesherBundleData,
  MaterialDocument,
  MaterialType,
  TargetPagesMode,
  WordSearchData,
} from '../types/material';
import { sanitizeMaterialForGenizah } from '../core/genizahGuard';
import { resolveTargetPages } from '../core/a4Fit';
import { exportMaterialToDocx } from '../exporters/docxExporter';
import { exportStandaloneInteractiveHtml } from '../exporters/standaloneHtmlExporter';
import {
  listDriveFolder,
  saveFormatsToDrive,
  type DriveItem,
} from '../services/googleDrive';
import { getGoogleSession, signInWithGoogle } from '../services/googleAuth';
import {
  sendEmailWithAttachment,
  shareFileOnDevice,
} from '../services/gmailService';
import { convertMaterialToType } from '../services/geminiService';
import { AppDialog } from './AppDialog';
import { WorksheetPaper, type A4FitStatus } from './WorksheetPaper';

interface MaterialPreviewAndEditorProps {
  doc: MaterialDocument;
  settings: AppSettings;
  onUpdateDoc: (updated: MaterialDocument) => void;
  onSaveToLibrary: (doc: MaterialDocument) => void;
  onOpenProjector: (doc: MaterialDocument) => void;
  onSwitchYearFolder?: (yearName: string, folderId: string) => void;
}

const CONVERT_OPTIONS: Array<{ type: MaterialType; label: string }> = [
  { type: 'worksheet', label: 'דף עבודה' },
  { type: 'summary', label: 'סיכום מסודר' },
  { type: 'quiz', label: 'חידון אינטראקטיבי' },
  { type: 'wordsearch', label: 'תפזורת מילים' },
  { type: 'crossword', label: 'תשבץ הגדרות' },
  { type: 'escape_room_digital', label: 'חדר בריחה (דיגיטלי)' },
  { type: 'escape_room_print', label: 'חדר בריחה (מודפס)' },
  { type: 'games_cards', label: 'משחק בינגו/כרטיסיות' },
];

function resolveDefaultFolder(doc: MaterialDocument, settings: AppSettings): string {
  return (
    doc.driveFolderId ||
    (doc.context === 'class_b'
      ? settings.quickSaveFolders.find((f) => f.id === 'class_b')?.folderId
      : doc.context === 'substitute'
        ? settings.quickSaveFolders.find((f) => f.id === 'sub')?.folderId
        : doc.subject === 'halacha'
          ? settings.quickSaveFolders.find((f) => f.id === 'halacha_d')
              ?.folderId
          : settings.quickSaveFolders.find((f) => f.id === 'class_d')
              ?.folderId) ||
    settings.activeYearFolderId
  );
}

export const MaterialPreviewAndEditor: React.FC<
  MaterialPreviewAndEditorProps
> = ({ doc, settings, onUpdateDoc, onSaveToLibrary, onOpenProjector }) => {
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [showAnswerKey, setShowAnswerKey] = useState(
    doc.printOptions.includeAnswerKey,
  );
  const [highlightAnswers, setHighlightAnswers] = useState(false);
  const [bundleSubView, setBundleSubView] = useState<
    'both' | 'daf_kesher' | 'mivdak'
  >('both');
  const [fitStatus, setFitStatus] = useState<A4FitStatus | null>(null);
  const handleFitStatusChange = useCallback((st: A4FitStatus) => {
    setFitStatus((prev) =>
      prev &&
      prev.targetPages === st.targetPages &&
      prev.fitLevel === st.fitLevel &&
      prev.fits === st.fits &&
      prev.effectiveFontPt === st.effectiveFontPt
        ? prev
        : st,
    );
  }, []);
  const currentTargetPages = resolveTargetPages(doc);

  // Responsive A4 preview scaling (zero horizontal scroll on mobile & desktop) + full-size tap viewer
  const stageRef = useRef<HTMLDivElement | null>(null);
  const innerSheetRef = useRef<HTMLDivElement | null>(null);
  const zoomDialogRef = useRef<HTMLDialogElement | null>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const [sheetNaturalHeight, setSheetNaturalHeight] = useState(1050);
  const [fullSizeOpen, setFullSizeOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<100 | 125>(100);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const updateScale = () => {
      const style = window.getComputedStyle(stageEl);
      const padX =
        (parseFloat(style.paddingLeft) || 0) +
        (parseFloat(style.paddingRight) || 0);
      const availWidth = Math.max(240, stageEl.clientWidth - padX);
      const nextScale = availWidth < 794 ? Math.max(0.28, availWidth / 794) : 1;
      setPreviewScale((prev) =>
        Math.abs(prev - nextScale) < 0.004 ? prev : nextScale,
      );
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const innerEl = innerSheetRef.current;
    if (!innerEl) return;
    const updateHeight = () => {
      const h = innerEl.scrollHeight || 1050;
      setSheetNaturalHeight((prev) => (Math.abs(prev - h) < 2 ? prev : h));
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(innerEl);
    return () => ro.disconnect();
  }, [doc.id, doc.updatedAt, showAnswerKey, bundleSubView]);

  useEffect(() => {
    const dlg = zoomDialogRef.current;
    if (!dlg) return;
    if (fullSizeOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [fullSizeOpen]);

  // Dialogs
  const [auditOpen, setAuditOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);

  // Drive save dialog state
  const [selectedFolderId, setSelectedFolderId] = useState(() =>
    resolveDefaultFolder(doc, settings),
  );
  const [driveFileName, setDriveFileName] = useState(
    doc.title.replace(/["\\/:*?<>|]/g, '').slice(0, 75),
  );
  const [saveDocx, setSaveDocx] = useState(true);
  const [savePdf, setSavePdf] = useState(true);
  const [saveGoogleDoc, setSaveGoogleDoc] = useState(false);
  const [saveHtml, setSaveHtml] = useState(
    doc.materialType === 'quiz' || doc.materialType === 'escape_room_digital',
  );
  const [browseItems, setBrowseItems] = useState<DriveItem[]>([]);
  const [browsingFolder, setBrowsingFolder] = useState(false);

  // Email dialog state
  const [emailTo, setEmailTo] = useState(
    settings.emailContacts[0]?.email || settings.ownerEmail,
  );
  const [emailSubject, setEmailSubject] = useState(doc.title);
  const [emailBody, setEmailBody] = useState(
    `שלום רב,\nמצורף התוצר "${doc.title}" מתוך מערכת עזר כנגדו.\nבברכה,\n${settings.teacherName}`,
  );
  const [emailFormat, setEmailFormat] = useState<'docx' | 'pdf' | 'html'>(
    'docx',
  );

  // Status banner
  const [busyMsg, setBusyMsg] = useState('');
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'ok' | 'err';
    text: string;
    link?: string;
  } | null>(null);

  const [convertTarget, setConvertTarget] = useState<MaterialType>('quiz');

  useEffect(() => {
    setSelectedFolderId(resolveDefaultFolder(doc, settings));
    setDriveFileName(doc.title.replace(/["\\/:*?<>|]/g, '').slice(0, 75));
    setEmailSubject(doc.title);
    setEmailBody(
      `שלום רב,\nמצורף התוצר "${doc.title}" מתוך מערכת עזר כנגדו.\nבברכה,\n${settings.teacherName}`,
    );
    setSaveHtml(
      doc.materialType === 'quiz' ||
        doc.materialType === 'escape_room_digital',
    );
    setShowAnswerKey(doc.printOptions.includeAnswerKey);
  }, [doc.id]);

  const updatePrintOpt = <K extends keyof MaterialDocument['printOptions']>(
    key: K,
    value: MaterialDocument['printOptions'][K],
  ) => {
    onUpdateDoc({
      ...doc,
      updatedAt: new Date().toISOString(),
      printOptions: { ...doc.printOptions, [key]: value },
    });
  };

  const handleDownloadWord = async () => {
    setBusyMsg('יוצר קובץ Word...');
    try {
      const blob = await exportMaterialToDocx(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.title.replace(/["\\/:*?<>|]/g, '') || 'ezer-kenegdo'}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusBanner({ kind: 'ok', text: 'קובץ Word (.docx) הורד למכשיר!' });
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה ביצוא Word',
      });
    } finally {
      setBusyMsg('');
    }
  };

  const handleDownloadHtml = () => {
    try {
      const blob = exportStandaloneInteractiveHtml(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.title.replace(/["\\/:*?<>|]/g, '')}.html`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusBanner({ kind: 'ok', text: 'קובץ HTML אינטראקטיבי הורד!' });
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה ביצוא HTML',
      });
    }
  };

  const handleNativeShare = async () => {
    try {
      const blob = await exportMaterialToDocx(doc);
      const shared = await shareFileOnDevice(
        blob,
        `${doc.title.replace(/["\\/:*?<>|]/g, '')}.docx`,
        doc.title,
      );
      if (!shared) {
        setStatusBanner({
          kind: 'err',
          text: 'שיתוף מהיר ישיר נתמך בעיקר בדפדפן הטלפון (Chrome באנדרואיד). במחשב השתמש ב"הורד Word" או "שמור בדרייב".',
        });
      }
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'השיתוף בוטל.',
      });
    }
  };

  const ensureGoogleConnected = async () => {
    const sess = getGoogleSession();
    if (!sess.connected) {
      await signInWithGoogle(settings.googleClientId, settings.ownerEmail);
    }
  };

  const handleSaveToDrive = async () => {
    setBusyMsg('מתחבר ושומר ל-Google Drive...');
    setStatusBanner(null);
    try {
      await ensureGoogleConnected();
      const docxBlob = await exportMaterialToDocx(doc);
      let htmlBlob: Blob | undefined;
      if (
        saveHtml &&
        (doc.materialType === 'quiz' ||
          doc.materialType === 'escape_room_digital' ||
          doc.materialType === 'escape_room_print')
      ) {
        htmlBlob = exportStandaloneInteractiveHtml(doc);
      }

      const res = await saveFormatsToDrive({
        docxBlob,
        baseName: driveFileName.trim() || doc.title,
        folderId: selectedFolderId,
        saveDocx,
        savePdf,
        saveGoogleDoc,
        standaloneHtmlBlob: htmlBlob,
        saveHtml,
      });

      const firstLink = res.uploaded[0]?.webViewLink;
      setDriveOpen(false);
      onSaveToLibrary({ ...doc, driveFolderId: selectedFolderId });
      setStatusBanner({
        kind: 'ok',
        text: `נשמרו ${res.uploaded.length} קבצים בדרייב בהצלחה!`,
        link: firstLink,
      });
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה בשמירה לדרייב.',
      });
    } finally {
      setBusyMsg('');
    }
  };

  const handleBrowseDrive = async (folderId: string) => {
    setBrowsingFolder(true);
    try {
      await ensureGoogleConnected();
      const items = await listDriveFolder(folderId);
      setBrowseItems(items.filter((i) => i.mimeType === 'application/vnd.google-apps.folder'));
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה בטעינת תיקיות דרייב',
      });
    } finally {
      setBrowsingFolder(false);
    }
  };

  const handleSendEmail = async () => {
    setBusyMsg('שולח מייל דרך Gmail...');
    setStatusBanner(null);
    try {
      await ensureGoogleConnected();
      let blob: Blob;
      let ext = 'docx';
      let mime =
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      if (
        emailFormat === 'html' &&
        (doc.materialType === 'quiz' ||
          doc.materialType === 'escape_room_digital')
      ) {
        blob = exportStandaloneInteractiveHtml(doc);
        ext = 'html';
        mime = 'text/html';
      } else if (emailFormat === 'pdf') {
        const docxBlob = await exportMaterialToDocx(doc);
        const saved = await saveFormatsToDrive({
          docxBlob,
          baseName: `temp-mail-${Date.now()}`,
          folderId: settings.activeYearFolderId,
          saveDocx: false,
          savePdf: true,
          saveGoogleDoc: false,
        });
        if (!saved.pdfBlob) {
          throw new Error('לא ניתן היה להפיק PDF לצרוף למייל.');
        }
        blob = saved.pdfBlob;
        ext = 'pdf';
        mime = 'application/pdf';
      } else {
        blob = await exportMaterialToDocx(doc);
      }

      await sendEmailWithAttachment({
        to: emailTo,
        subject: emailSubject,
        bodyText: emailBody,
        attachmentBlob: blob,
        attachmentName: `${doc.title.replace(/["\\/:*?<>|]/g, '')}.${ext}`,
        attachmentMimeType: mime,
      });
      setEmailOpen(false);
      setStatusBanner({
        kind: 'ok',
        text: `המייל נשלח בהצלחה אל ${emailTo}!`,
      });
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה בשליחת המייל',
      });
    } finally {
      setBusyMsg('');
    }
  };

  const handleConvert = async () => {
    setBusyMsg('ממיר את התוכן לתוצר חדש...');
    setStatusBanner(null);
    try {
      const converted = await convertMaterialToType(
        doc,
        convertTarget,
        settings.geminiApiKey,
        settings.geminiModel,
      );
      onUpdateDoc(converted);
      onSaveToLibrary(converted);
      setStatusBanner({
        kind: 'ok',
        text: 'התוכן הומר בהצלחה לתוצר החדש!',
      });
    } catch (e) {
      setStatusBanner({
        kind: 'err',
        text: e instanceof Error ? e.message : 'שגיאה בהמרת התוצר',
      });
    } finally {
      setBusyMsg('');
    }
  };

  const canProjectInteractive =
    doc.materialType === 'quiz' ||
    doc.materialType === 'escape_room_digital' ||
    doc.materialType === 'escape_room_print';

  const applyManualTitleEdit = (newTitle: string, newSubtitle: string) => {
    const audited = sanitizeMaterialForGenizah({
      ...doc,
      title: newTitle,
      subtitle: newSubtitle,
      updatedAt: new Date().toISOString(),
    });
    onUpdateDoc(audited);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Action Toolbar */}
      <div
        className="surface-card no-print preview-toolbar"
        style={{
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              className={`pill-badge ${
                doc.genizahAudit.clean
                  ? 'pill-ok'
                  : doc.genizahAudit.findings.some(
                        (f) =>
                          f.kind === 'possible_verse' ||
                          f.kind === 'mixed_gender',
                      )
                    ? 'pill-warn'
                    : 'pill-ok'
              }`}
              style={{ cursor: 'pointer' }}
            >
              {doc.genizahAudit.findings.some(
                (f) => f.kind === 'possible_verse' || f.kind === 'mixed_gender',
              ) ? (
                <AlertTriangle size={15} />
              ) : (
                <CheckCircle2 size={15} />
              )}
              <span>
                {doc.genizahAudit.autoReplacedCount > 0
                  ? `שומר גניזה: תוקנו ${doc.genizahAudit.autoReplacedCount} שמות אוטומטית`
                  : doc.genizahAudit.findings.length > 0
                    ? `שומר גניזה: ${doc.genizahAudit.findings.length} הערות לבדיקה`
                    : 'נקי מחשש גניזה ופסוקים ✓'}
              </span>
            </button>

            {fitStatus && fitStatus.targetPages !== 'auto' ? (
              <span
                className={`pill-badge ${fitStatus.fits ? 'pill-ok' : 'pill-warn'}`}
                title={
                  fitStatus.fits
                    ? `התוכן מותאם להדפסה על ${fitStatus.targetPages === 1 ? 'עמוד A4 אחד' : '2 עמודי A4'} ללא גלישה`
                    : 'התוכן ארוך מדי לעמוד אחד — מומלץ לעבור ל-2 טורים או ל-2 עמודים'
                }
              >
                {fitStatus.fits ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <AlertTriangle size={14} />
                )}
                <span>
                  {fitStatus.fits
                    ? fitStatus.fitLevel > 0
                      ? `הותאם אוטומטית ל־${fitStatus.targetPages === 1 ? 'עמוד A4 אחד' : '2 עמודי A4'} ✓`
                      : fitStatus.targetPages === 1
                        ? 'מותאם לעמוד A4 אחד ✓'
                        : 'מותאם ל־2 עמודי A4 ✓'
                    : 'עמוס מדי לעמוד אחד — מומלץ 2 טורים או 2 עמודים'}
                </span>
              </span>
            ) : null}

            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'preview' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('preview')}
            >
              <Eye size={16} />
              <span>תצוגת דף</span>
            </button>

            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'edit' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('edit')}
            >
              <Edit3 size={16} />
              <span>עריכה מהירה</span>
            </button>

            {canProjectInteractive ? (
              <button
                type="button"
                className="btn btn-sm btn-gold"
                onClick={() => onOpenProjector(doc)}
              >
                <Play size={16} />
                <span>הפעל במצב הקרנה לכיתה</span>
              </button>
            ) : null}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => window.print()}
            >
              <Printer size={16} />
              <span>הדפס / PDF</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleDownloadWord}
              disabled={Boolean(busyMsg)}
            >
              <Download size={16} />
              <span>הורד Word</span>
            </button>

            {canProjectInteractive ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleDownloadHtml}
              >
                <FileText size={16} />
                <span>HTML משחק</span>
              </button>
            ) : null}

            <button
              type="button"
              className="btn btn-sm btn-gold"
              onClick={() => setDriveOpen(true)}
              disabled={Boolean(busyMsg)}
            >
              <FolderUp size={16} />
              <span>שמור בדרייב</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setEmailOpen(true)}
              disabled={Boolean(busyMsg)}
            >
              <Mail size={16} />
              <span>שלח במייל</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleNativeShare}
              title="שיתוף מהיר בנייד (וואטסאפ / מייל)"
            >
              <Share2 size={16} />
              <span>שתף</span>
            </button>
          </div>
        </div>

        {/* Formatting & Conversion Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
            fontSize: '0.84rem',
          }}
        >
          <button
            type="button"
            className={`pill-chip ${doc.printOptions.colorMode === 'bw' ? 'selected' : ''}`}
            onClick={() =>
              updatePrintOpt(
                'colorMode',
                doc.printOptions.colorMode === 'bw' ? 'color' : 'bw',
              )
            }
          >
            <span>
              {doc.printOptions.colorMode === 'bw' ? 'מצב שחור-לבן לצילום ✓' : 'צבעוני (עבור לשחור-לבן)'}
            </span>
          </button>

          <button
            type="button"
            className={`pill-chip ${doc.printOptions.twoColumns ? 'selected' : ''}`}
            onClick={() =>
              updatePrintOpt('twoColumns', !doc.printOptions.twoColumns)
            }
          >
            <Columns2 size={15} />
            <span>שני טורים</span>
          </button>

          <button
            type="button"
            className={`pill-chip ${doc.printOptions.showChavruta ? 'selected' : ''}`}
            onClick={() =>
              updatePrintOpt('showChavruta', !doc.printOptions.showChavruta)
            }
          >
            <span>שורת חברותא</span>
          </button>

          <button
            type="button"
            className={`pill-chip ${showAnswerKey ? 'selected-gold' : ''}`}
            onClick={() => setShowAnswerKey((s) => !s)}
          >
            <span>תשובון למורה</span>
          </button>

          {(doc.materialType === 'wordsearch' ||
            doc.materialType === 'crossword') ? (
            <button
              type="button"
              className={`pill-chip ${highlightAnswers ? 'selected-gold' : ''}`}
              onClick={() => setHighlightAnswers((h) => !h)}
            >
              <span>הצג פתרון על הלוח</span>
            </button>
          ) : null}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>מסגרת:</span>
            <select
              className="select"
              style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }}
              value={doc.printOptions.borderStyle}
              onChange={(e) =>
                updatePrintOpt('borderStyle', e.target.value as BorderStyle)
              }
            >
              <option value="clean">נקייה</option>
              <option value="classic_trees">כפולה קלאסית</option>
              <option value="none">ללא</option>
            </select>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>גופן:</span>
            <select
              className="select"
              style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }}
              value={doc.printOptions.fontSizePt}
              onChange={(e) =>
                updatePrintOpt('fontSizePt', Number(e.target.value))
              }
            >
              <option value={11}>11pt</option>
              <option value={12}>12pt</option>
              <option value={13}>13pt</option>
              <option value={14}>14pt (מוגדל)</option>
              <option value={16}>16pt (פרטני גדול)</option>
            </select>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>עמודים (A4):</span>
            <select
              className="select"
              style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }}
              value={String(currentTargetPages)}
              onChange={(e) => {
                const raw = e.target.value;
                const next: TargetPagesMode =
                  raw === '1' ? 1 : raw === '2' ? 2 : 'auto';
                updatePrintOpt('targetPages', next);
              }}
            >
              <option value="1">עמוד A4 אחד (ללא גלישה)</option>
              <option value="2">2 עמודי A4</option>
              <option value="auto">אוטומטי (מרובה עמודים)</option>
            </select>
          </label>

          {doc.materialType === 'daf_kesher_bundle' ? (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span>הצג:</span>
              <select
                className="select"
                style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }}
                value={bundleSubView}
                onChange={(e) =>
                  setBundleSubView(
                    e.target.value as 'both' | 'daf_kesher' | 'mivdak',
                  )
                }
              >
                <option value="both">דף קשר + מבדק</option>
                <option value="daf_kesher">דף קשר בלבד</option>
                <option value="mivdak">מבדק בלבד</option>
              </select>
            </label>
          ) : null}

          <div style={{ marginInlineStart: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="select"
              style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }}
              value={convertTarget}
              onChange={(e) => setConvertTarget(e.target.value as MaterialType)}
              aria-label="המרה לסוג תוצר אחר"
            >
              {CONVERT_OPTIONS.map((o) => (
                <option key={o.type} value={o.type}>
                  המר ל: {o.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleConvert}
              disabled={Boolean(busyMsg)}
            >
              <Sparkles size={15} />
              <span>המר</span>
            </button>
          </div>
        </div>
      </div>

      {busyMsg ? (
        <div className="pill-badge pill-warn no-print" style={{ padding: '10px 14px' }}>
          <RefreshCw size={16} />
          <span>{busyMsg}</span>
        </div>
      ) : null}

      {statusBanner ? (
        <div
          className={`pill-badge no-print ${
            statusBanner.kind === 'ok' ? 'pill-ok' : 'pill-danger'
          }`}
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            justifyContent: 'space-between',
          }}
        >
          <span>{statusBanner.text}</span>
          {statusBanner.link ? (
            <a href={statusBanner.link} target="_blank" rel="noreferrer">
              פתח בדרייב
            </a>
          ) : null}
        </div>
      ) : null}

      {/* Quick Manual Editor Panel */}
      {viewMode === 'edit' ? (
        <div className="surface-card no-print" style={{ display: 'grid', gap: 14 }}>
          <h2 className="section-heading">עריכה ידנית מהירה לפני הדפסה או שמירה</h2>
          <div className="form-grid">
            <div className="field">
              <label>כותרת ראשית:</label>
              <input
                className="input"
                value={doc.title}
                onChange={(e) => applyManualTitleEdit(e.target.value, doc.subtitle)}
              />
            </div>
            <div className="field">
              <label>כותרת משנה:</label>
              <input
                className="input"
                value={doc.subtitle}
                onChange={(e) => applyManualTitleEdit(doc.title, e.target.value)}
              />
            </div>
          </div>

          {doc.payload.type === 'wordsearch' ? (
            <div className="field">
              <label>מילות התפזורת (מופרדות בפסיק):</label>
              <textarea
                className="textarea"
                value={doc.payload.words.join(', ')}
                onChange={(e) => {
                  const wsPayload = doc.payload as WordSearchData;
                  const words = e.target.value
                    .split(',')
                    .map((w) => w.trim())
                    .filter(Boolean);
                  onUpdateDoc(
                    sanitizeMaterialForGenizah({
                      ...doc,
                      payload: { ...wsPayload, words },
                    }),
                  );
                }}
              />
            </div>
          ) : null}

          {doc.payload.type === 'crossword' ? (
            <div className="field">
              <label>עריכת הגדרות ומילים בתשבץ (שורה לכל מילה: מילה | הגדרה):</label>
              <textarea
                className="textarea"
                value={doc.payload.entries
                  .map((en) => `${en.word} | ${en.clue}`)
                  .join('\n')}
                onChange={(e) => {
                  const cwPayload = doc.payload as CrosswordData;
                  const entries = e.target.value
                    .split('\n')
                    .map((line) => {
                      const [w, ...rest] = line.split('|');
                      return {
                        word: (w || '').trim(),
                        clue: rest.join('|').trim(),
                      };
                    })
                    .filter((x) => x.word && x.clue);
                  onUpdateDoc(
                    sanitizeMaterialForGenizah({
                      ...doc,
                      payload: { ...cwPayload, entries },
                    }),
                  );
                }}
              />
            </div>
          ) : null}

          {doc.payload.type === 'daf_kesher_bundle' ? (
            <div className="field">
              <label>הערת פתיחה להורים:</label>
              <textarea
                className="textarea"
                value={doc.payload.openingNote}
                onChange={(e) => {
                  const p = doc.payload as DafKesherBundleData;
                  onUpdateDoc(
                    sanitizeMaterialForGenizah({
                      ...doc,
                      payload: { ...p, openingNote: e.target.value },
                    }),
                  );
                }}
              />
            </div>
          ) : null}

          <div className="field">
            <label>עריכת תוכן מלא מתקדמת (JSON מאובטח — ערוך טקסטים ובדוק מיד בתצוגה):</label>
            <textarea
              className="textarea"
              dir="rtl"
              style={{ minHeight: 200, fontFamily: 'monospace', fontSize: '0.84rem' }}
              value={JSON.stringify(doc.payload, null, 2)}
              onChange={(e) => {
                try {
                  const parsed = JSON.parse(e.target.value);
                  onUpdateDoc(
                    sanitizeMaterialForGenizah({
                      ...doc,
                      payload: parsed,
                    }),
                  );
                } catch {
                  // Ignore intermediate invalid typing until valid JSON
                }
              }}
            />
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onSaveToLibrary(doc);
              setViewMode('preview');
            }}
          >
            <CheckCircle2 size={18} />
            <span>סיים עריכה וצפה בדף המוכן</span>
          </button>
        </div>
      ) : null}

      {/* Live A4 Sheet — scaled to fit viewport width cleanly without horizontal scroll */}
      <div ref={stageRef} className="preview-stage">
        {previewScale < 0.98 ? (
          <div className="sheet-zoom-hint no-print">
            <span>
              תצוגה מוקטנת מותאמת למסך ({Math.round(previewScale * 100)}%) — לחץ על הדף לצפייה בגודל מלא
            </span>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setFullSizeOpen(true)}
            >
              <Maximize2 size={15} />
              <span>הגדל לגודל מלא</span>
            </button>
          </div>
        ) : null}

        <div
          dir="ltr"
          className={`sheet-scale-viewport ${previewScale < 0.98 ? 'is-scaled' : ''}`}
          style={{
            width: Math.round(794 * previewScale),
            height: Math.ceil(sheetNaturalHeight * previewScale),
          }}
          role={previewScale < 0.98 ? 'button' : undefined}
          tabIndex={previewScale < 0.98 ? 0 : undefined}
          aria-label={
            previewScale < 0.98
              ? 'לחץ לצפייה בדף בגודל מלא'
              : undefined
          }
          onClick={() => {
            if (previewScale < 0.98) setFullSizeOpen(true);
          }}
          onKeyDown={(e) => {
            if (previewScale < 0.98 && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setFullSizeOpen(true);
            }
          }}
        >
          <div
            ref={innerSheetRef}
            className="sheet-scale-inner"
            style={{
              transform: previewScale < 1 ? `scale(${previewScale})` : 'none',
            }}
          >
            <WorksheetPaper
              doc={doc}
              showAnswerKeyPage={showAnswerKey}
              highlightPuzzleAnswers={highlightAnswers}
              bundleSubView={bundleSubView}
              onFitStatusChange={handleFitStatusChange}
            />
          </div>
        </div>
      </div>

      {/* Full-Size Sheet Zoom Viewer (opened when tapping miniature sheet on mobile / narrow screens) */}
      <dialog
        ref={zoomDialogRef}
        className="sheet-zoom-dialog no-print"
        onClose={() => setFullSizeOpen(false)}
      >
        <div className="sheet-zoom-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ZoomIn size={18} />
            <strong>תצוגה בגודל מלא — {doc.title}</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${zoomPercent === 100 ? 'btn-gold' : ''}`}
              onClick={() => setZoomPercent(100)}
            >
              100%
            </button>
            <button
              type="button"
              className={`btn btn-sm ${zoomPercent === 125 ? 'btn-gold' : ''}`}
              onClick={() => setZoomPercent(125)}
            >
              125%
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setFullSizeOpen(false);
                window.setTimeout(() => window.print(), 60);
              }}
            >
              <Printer size={15} />
              <span>הדפס / PDF</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setFullSizeOpen(false)}
            >
              <X size={16} />
              <span>סגור</span>
            </button>
          </div>
        </div>
        <div className="sheet-zoom-body">
          {fullSizeOpen ? (
            <div
              dir="ltr"
              className="sheet-zoom-canvas"
              style={{
                width: Math.round(794 * (zoomPercent / 100)),
              }}
            >
              <div
                style={{
                  width: 794,
                  transform:
                    zoomPercent !== 100
                      ? `scale(${zoomPercent / 100})`
                      : 'none',
                  transformOrigin: 'top left',
                }}
              >
                <WorksheetPaper
                  doc={doc}
                  showAnswerKeyPage={showAnswerKey}
                  highlightPuzzleAnswers={highlightAnswers}
                  bundleSubView={bundleSubView}
                />
              </div>
            </div>
          ) : null}
        </div>
      </dialog>

      {/* Genizah Audit Modal */}
      <AppDialog
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="דוח שומר גניזה ואימות מקורות"
      >
        <p style={{ margin: 0 }}>
          המערכת סורקת אוטומטית כל תוצר כדי למנוע כתיבת שמות קדושים (ומשתמשת אך ורק ב־<strong>ה׳</strong> וב־<strong>אלקים</strong>), ומתריעה על חשש לפסוקים או לשון מעורבת.
        </p>
        {doc.genizahAudit.findings.length === 0 ? (
          <div className="pill-badge pill-ok" style={{ padding: '10px 14px' }}>
            לא נמצאו שמות קדושים, טעמי מקרא, פסוקים חשודים או ניסוח מעורב.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {doc.genizahAudit.findings.map((f, idx) => (
              <div
                key={idx}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-subtle)',
                  fontSize: '0.9rem',
                }}
              >
                <strong>{f.location}:</strong> {f.message}
              </div>
            ))}
          </div>
        )}
      </AppDialog>

      {/* Save to Google Drive Dialog */}
      <AppDialog
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        title="שמירה ב-Google Drive"
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setDriveOpen(false)}
            >
              ביטול
            </button>
            <button
              type="button"
              className="btn btn-gold"
              onClick={handleSaveToDrive}
              disabled={Boolean(busyMsg)}
            >
              <FolderUp size={18} />
              <span>שמור עכשיו לדרייב</span>
            </button>
          </>
        }
      >
        <div className="field">
          <label>שם הקובץ בדרייב:</label>
          <input
            className="input"
            value={driveFileName}
            onChange={(e) => setDriveFileName(e.target.value)}
          />
        </div>

        <div className="field">
          <label>תיקיית יעד מהירה (שנה פעילה: אורות רשי {settings.activeYearName}):</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {settings.quickSaveFolders.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`pill-chip ${selectedFolderId === f.folderId ? 'selected' : ''}`}
                onClick={() => setSelectedFolderId(f.folderId)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => handleBrowseDrive(selectedFolderId)}
            disabled={browsingFolder}
          >
            {browsingFolder ? 'טוען תתי-תיקיות...' : 'הצג תתי-תיקיות בתיקייה הנבחרת'}
          </button>
          {browseItems.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {browseItems.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  className={`pill-chip ${selectedFolderId === sub.id ? 'selected-gold' : ''}`}
                  onClick={() => setSelectedFolderId(sub.id)}
                >
                  📁 {sub.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="field">
          <label>פורמטים לשמירה:</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={saveDocx}
                onChange={(e) => setSaveDocx(e.target.checked)}
              />
              <span>Word (.docx)</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={savePdf}
                onChange={(e) => setSavePdf(e.target.checked)}
              />
              <span>PDF להדפסה/וואטסאפ</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={saveGoogleDoc}
                onChange={(e) => setSaveGoogleDoc(e.target.checked)}
              />
              <span>Google Docs</span>
            </label>
            {canProjectInteractive ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={saveHtml}
                  onChange={(e) => setSaveHtml(e.target.checked)}
                />
                <span>משחק HTML אינטראקטיבי</span>
              </label>
            ) : null}
          </div>
        </div>
      </AppDialog>

      {/* Send Email Dialog */}
      <AppDialog
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        title="שליחת תוצר במייל (Gmail)"
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setEmailOpen(false)}
            >
              ביטול
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSendEmail}
              disabled={Boolean(busyMsg) || !emailTo.trim()}
            >
              <Mail size={18} />
              <span>שלח עכשיו</span>
            </button>
          </>
        }
      >
        <div className="field">
          <label>בחירה מהירה מנמענים שמורים:</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {settings.emailContacts.map((c) => (
              <button
                key={c.id}
                type="button"
                className="pill-chip"
                onClick={() => {
                  if (c.email) setEmailTo(c.email);
                  if (c.defaultSubjectPrefix) {
                    setEmailSubject(`${c.defaultSubjectPrefix}${doc.title}`);
                  }
                  if (c.defaultBodyTemplate) {
                    setEmailBody(c.defaultBodyTemplate);
                  }
                }}
              >
                {c.label} {c.email ? `(${c.email})` : '(הגדר מייל)'}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>כתובת מייל יעד:</label>
          <input
            className="input"
            type="email"
            dir="ltr"
            value={emailTo}
            onChange={(e) => setEmailTo(e.target.value)}
            placeholder="example@gmail.com"
          />
        </div>

        <div className="field">
          <label>נושא ההודעה:</label>
          <input
            className="input"
            value={emailSubject}
            onChange={(e) => setEmailSubject(e.target.value)}
          />
        </div>

        <div className="field">
          <label>פורמט קובץ מצורף:</label>
          <select
            className="select"
            value={emailFormat}
            onChange={(e) =>
              setEmailFormat(e.target.value as 'docx' | 'pdf' | 'html')
            }
          >
            <option value="docx">Word (.docx)</option>
            <option value="pdf">PDF מוכן להדפסה</option>
            {canProjectInteractive ? (
              <option value="html">קובץ משחק HTML</option>
            ) : null}
          </select>
        </div>

        <div className="field">
          <label>תוכן ההודעה:</label>
          <textarea
            className="textarea"
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
          />
        </div>
      </AppDialog>
    </div>
  );
};
