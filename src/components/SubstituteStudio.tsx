import React, { useState } from 'react';
import { Lightbulb, Sparkles, Wand2, Clock } from 'lucide-react';
import type {
  AppSettings,
  GenderMode,
  MaterialDocument,
  SubstituteIdea,
} from '../types/material';
import { createDemoMaterial } from '../core/defaults';
import {
  generateMaterialWithGemini,
  generateSubstituteIdeasWithGemini,
  getOfflineSubstituteIdeas,
} from '../services/geminiService';

interface SubstituteStudioProps {
  settings: AppSettings;
  onCreated: (doc: MaterialDocument) => void;
}

const GRADES = [
  'כיתה א׳',
  'כיתה ב׳',
  'כיתה ג׳',
  'כיתה ד׳',
  'כיתה ה׳',
  'כיתה ו׳',
];

const QUICK_TOPICS = [
  'שפה והבעה / משחקי מילים',
  'מתמטיקה וחידות הגיון',
  'מדעים, טבע והחלל',
  'היסטוריה וידיעת ארץ ישראל',
  'ערכים, חברות וכישורי חיים',
  'תורה / פרשת שבוע',
];

export const SubstituteStudio: React.FC<SubstituteStudioProps> = ({
  settings,
  onCreated,
}) => {
  const [gradeLabel, setGradeLabel] = useState('כיתה ה׳');
  const [gender, setGender] = useState<GenderMode>('boys');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [optionalTopic, setOptionalTopic] = useState('');
  const [ideas, setIdeas] = useState<SubstituteIdea[]>(() =>
    getOfflineSubstituteIdeas('כיתה ה׳', 'boys', ''),
  );
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [loadingBuild, setLoadingBuild] = useState(false);
  const [error, setError] = useState('');

  const handleGetIdeas = async () => {
    setError('');
    setLoadingIdeas(true);
    try {
      const result = await generateSubstituteIdeasWithGemini(
        gradeLabel,
        gender,
        durationMinutes,
        optionalTopic,
        settings.geminiApiKey,
        settings.geminiModel,
      );
      setIdeas(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בקבלת הצעות.');
    } finally {
      setLoadingIdeas(false);
    }
  };

  const handleBuildFromIdea = async (idea: SubstituteIdea) => {
    setError('');
    setLoadingBuild(true);
    try {
      const nikud =
        gradeLabel.includes('א׳') || gradeLabel.includes('ב׳')
          ? 'full'
          : 'hard_words';

      if (!settings.geminiApiKey.trim()) {
        // Build rich demo lesson plan customized with the selected idea
        const demo = createDemoMaterial(
          idea.recommendedOutput === 'quiz' ||
            idea.recommendedOutput === 'wordsearch' ||
            idea.recommendedOutput === 'life_skills'
            ? idea.recommendedOutput
            : 'lesson_plan',
        );
        demo.context = 'substitute';
        demo.gradeLabel = gradeLabel;
        demo.gender = gender;
        demo.nikud = nikud;
        demo.subjectLabel = idea.subjectLabel;
        demo.title = `${idea.title} — ${gradeLabel}`;
        demo.subtitle = `שיעור מילוי מקום (${durationMinutes} דקות) • ${gradeLabel} ${gender === 'boys' ? 'בנים' : 'בנות'}`;
        if (demo.payload.type === 'lesson_plan') {
          demo.payload.durationMinutes = durationMinutes;
          demo.payload.openingHook = idea.hook;
        }
        onCreated(demo);
        return;
      }

      const doc = await generateMaterialWithGemini(
        {
          materialType: 'lesson_plan',
          context: 'substitute',
          gradeLabel,
          gender,
          nikud,
          subject: 'general',
          customSubjectLabel: idea.subjectLabel,
          topic: `${idea.title} (${idea.activitySummary})`,
          durationMinutes,
        },
        settings.geminiApiKey,
        settings.geminiModel,
      );
      onCreated(doc);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בבניית השיעור.');
    } finally {
      setLoadingBuild(false);
    }
  };

  const handleBuildCustomTopicNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionalTopic.trim()) {
      setError('בחר הצעה מהרשימה או כתוב נושא לשיעור.');
      return;
    }
    await handleBuildFromIdea({
      id: 'custom',
      title: optionalTopic.trim(),
      subjectLabel: optionalTopic.trim(),
      hook: 'שאלת פתיחה מסקרנת על הלוח',
      activitySummary: `מערך שיעור ודף פעילות מותאמים עבור ${gradeLabel}`,
      recommendedOutput: 'lesson_plan',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={handleBuildCustomTopicNow} className="surface-card">
        <h2 className="section-heading">
          <Clock size={20} />
          <span>מילוי מקום חכם — לכל כיתה ולכל מקצוע</span>
        </h2>
        <p style={{ margin: '0 0 14px', color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
          נכנסת לכיתה אחרת בהתרעה קצרה, גם במקצוע שאינו המקצוע הרגיל שלך? בחר שכבת גיל ומגדר, כתוב נושא או קבל הצעות מוכנות — והאפליקציה תכין מערך שיעור + דף פעילות לתלמידים תוך שניות.
        </p>

        <div className="field" style={{ marginBottom: 12 }}>
          <label>איזו כיתה אתה מחליף?</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                className={`pill-chip ${gradeLabel === g ? 'selected' : ''}`}
                onClick={() => setGradeLabel(g)}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>מגדר הכיתה:</label>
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
            <label>משך השיעור:</label>
            <select
              className="select"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            >
              <option value={45}>שיעור בודד (45 דקות)</option>
              <option value={90}>שיעור כפול (90 דקות)</option>
            </select>
          </div>

          <div className="field">
            <label>נושא מבוקש (אופציונלי — מכל תחום דעת):</label>
            <input
              className="input"
              value={optionalTopic}
              onChange={(e) => setOptionalTopic(e.target.value)}
              placeholder="למשל: מערכת השמש, כפל וחילוק, מסע בארץ..."
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {QUICK_TOPICS.map((qt) => (
            <button
              key={qt}
              type="button"
              className="pill-chip"
              style={{ minHeight: 34, fontSize: '0.82rem' }}
              onClick={() => setOptionalTopic(qt)}
            >
              {qt}
            </button>
          ))}
        </div>

        {error ? (
          <div className="pill-badge pill-danger" style={{ marginBottom: 10 }}>
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleGetIdeas}
            disabled={loadingIdeas || loadingBuild}
          >
            <Lightbulb size={18} />
            <span>
              {loadingIdeas
                ? 'חושב על רעיונות מעניינים...'
                : 'הצע לי רעיונות לשיעור מעניין'}
            </span>
          </button>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loadingBuild || loadingIdeas}
          >
            <Sparkles size={18} />
            <span>
              {loadingBuild
                ? 'מכין מערך שיעור ודף לתלמידים...'
                : 'צור מערך + חומרים מהנושא שכתבתי'}
            </span>
          </button>
        </div>
      </form>

      {/* Idea Cards */}
      <section className="surface-card">
        <h3 className="section-heading">
          רעיונות מותאמים ל{gradeLabel} ({gender === 'boys' ? 'בנים' : 'בנות'}):
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 12,
          }}
        >
          {ideas.map((idea) => (
            <div
              key={idea.id}
              style={{
                border: '1.5px solid var(--border)',
                borderRadius: 14,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                background: 'var(--bg-page)',
              }}
            >
              <span className="pill-badge" style={{ alignSelf: 'flex-start' }}>
                {idea.subjectLabel}
              </span>
              <strong style={{ fontSize: '1rem', color: 'var(--ink-primary)' }}>
                {idea.title}
              </strong>
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-body)' }}>
                <strong>פתיחה:</strong> {idea.hook}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                {idea.activitySummary}
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                style={{ marginTop: 'auto' }}
                disabled={loadingBuild}
                onClick={() => handleBuildFromIdea(idea)}
              >
                <Wand2 size={15} />
                <span>בחר והכן מערך שיעור + דף</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
