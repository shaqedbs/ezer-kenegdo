import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Clock,
  HelpCircle,
  KeyRound,
  Lock,
  LockOpen,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { EscapeRoomData, MaterialDocument } from '../types/material';

interface InteractiveEscapeRoomProps {
  doc: MaterialDocument;
  onExitProjector: () => void;
}

export const InteractiveEscapeRoom: React.FC<InteractiveEscapeRoomProps> = ({
  doc,
  onExitProjector,
}) => {
  const data = doc.payload as EscapeRoomData;
  const stations = data.stations || [];

  const [step, setStep] = useState<'intro' | 'playing' | 'victory'>('intro');
  const [stationIdx, setStationIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [hintTier, setHintTier] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null,
  );
  const [collectedCodes, setCollectedCodes] = useState<string[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (step !== 'playing') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const currentStation = stations[stationIdx];

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleCheck = (candidate: string) => {
    if (!currentStation) return;
    const cleanCand = candidate.trim();
    const cleanAnswer = currentStation.correctAnswer.trim();

    if (cleanCand === cleanAnswer) {
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      setCollectedCodes((prev) => [...prev, currentStation.codeDigitOrWord]);
      setFeedback({
        ok: true,
        msg: `המנעול נפתח! קיבלתם את הרמז/ספרה: ${currentStation.codeDigitOrWord}. ${currentStation.explanation}`,
      });
    } else {
      setFeedback({
        ok: false,
        msg: 'הקוד עדיין לא מדויק — בדקו שוב או היעזרו ברמז.',
      });
    }
  };

  const handleAdvance = () => {
    setFeedback(null);
    setInputValue('');
    setHintTier(0);
    if (stationIdx + 1 >= stations.length) {
      confetti({ particleCount: 150, spread: 95, origin: { y: 0.55 } });
      setStep('victory');
    } else {
      setStationIdx((i) => i + 1);
    }
  };

  const handleRestart = () => {
    setStep('intro');
    setStationIdx(0);
    setInputValue('');
    setHintTier(0);
    setFeedback(null);
    setCollectedCodes([]);
    setElapsedSeconds(0);
  };

  return (
    <div className="projector-shell">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          maxWidth: 880,
          width: '100%',
          marginInline: 'auto',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <button type="button" className="btn btn-sm" onClick={onExitProjector}>
          <ArrowRight size={16} />
          <span>חזרה למצב מורה</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.12)',
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: '0.9rem',
            }}
          >
            <Clock size={16} />
            <span>{formatTime(elapsedSeconds)}</span>
          </span>
          {collectedCodes.length > 0 ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(245,158,11,0.22)',
                border: '1px solid #f59e0b',
                padding: '6px 12px',
                borderRadius: 999,
                fontSize: '0.9rem',
                fontWeight: 700,
              }}
            >
              <KeyRound size={16} />
              <span>קוד שנצבר: {collectedCodes.join(' - ')}</span>
            </span>
          ) : null}
        </div>
      </div>

      <div style={{ textAlign: 'center', maxWidth: 880, width: '100%', marginInline: 'auto' }}>
        <h1 style={{ margin: '4px 0', color: '#fde68a', fontSize: '1.85rem' }}>
          {doc.title}
        </h1>
        <div style={{ opacity: 0.9 }}>{data.missionTitle}</div>
      </div>

      <div className="projector-card">
        {step === 'intro' ? (
          <div style={{ textAlign: 'center', padding: '12px 6px' }}>
            <Lock size={48} color="#b8862d" />
            <h2 style={{ margin: '12px 0 8px', color: '#14294b' }}>
              תדריך משימה
            </h2>
            <p style={{ fontSize: '1.12rem', lineHeight: 1.7, maxWidth: 640, marginInline: 'auto' }}>
              {data.backstory}
            </p>
            <div style={{ margin: '16px 0', color: '#475569', fontWeight: 600 }}>
              מספר תחנות במסע: {stations.length}
            </div>
            <button
              type="button"
              className="btn btn-gold"
              style={{ minHeight: 50, paddingInline: 28, fontSize: '1.05rem' }}
              onClick={() => setStep('playing')}
            >
              <LockOpen size={19} />
              <span>התחילו לפתוח את התחנות!</span>
            </button>
          </div>
        ) : null}

        {step === 'playing' && currentStation ? (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
                color: '#b45309',
                fontWeight: 700,
              }}
            >
              <span>
                תחנה {stationIdx + 1} מתוך {stations.length}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                {stations.map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      background:
                        idx < stationIdx
                          ? '#15803d'
                          : idx === stationIdx
                            ? '#f59e0b'
                            : '#cbd5e1',
                    }}
                  />
                ))}
              </div>
            </div>

            <h2 style={{ margin: '0 0 8px', color: '#14294b' }}>
              {currentStation.title}
            </h2>
            <p style={{ color: '#334155', marginBottom: 14 }}>
              {currentStation.storyIntro}
            </p>

            <div
              style={{
                background: '#eef4ff',
                border: '1.5px solid #93c5fd',
                borderRadius: 12,
                padding: '14px 16px',
                fontSize: '1.15rem',
                fontWeight: 700,
                color: '#0f172a',
                marginBottom: 16,
              }}
            >
              {currentStation.question}
            </div>

            {currentStation.options?.length ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {currentStation.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="btn"
                    style={{ justifyContent: 'flex-start', textAlign: 'right' }}
                    disabled={Boolean(feedback?.ok)}
                    onClick={() => handleCheck(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCheck(inputValue);
                }}
                style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
              >
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 200 }}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="הזן את הקוד או התשובה..."
                  disabled={Boolean(feedback?.ok)}
                />
                <button
                  type="submit"
                  className="btn btn-gold"
                  disabled={Boolean(feedback?.ok)}
                >
                  <LockOpen size={18} />
                  <span>פתח מנעול</span>
                </button>
              </form>
            )}

            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setHintTier((t) => Math.min(2, t + 1))}
              >
                <HelpCircle size={16} />
                <span>{hintTier === 0 ? 'קבל רמז' : hintTier === 1 ? 'רמז נוסף' : 'כל הרמזים הוצגו'}</span>
              </button>
            </div>

            {hintTier >= 1 ? (
              <div className="word-bank-box" style={{ marginTop: 10, textAlign: 'right' }}>
                <div>
                  <strong>רמז 1:</strong> {currentStation.hint1}
                </div>
                {hintTier >= 2 ? (
                  <div style={{ marginTop: 4 }}>
                    <strong>רמז 2:</strong> {currentStation.hint2}
                  </div>
                ) : null}
              </div>
            ) : null}

            {feedback ? (
              <div
                style={{
                  marginTop: 14,
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: feedback.ok ? '#eaf8ee' : '#fdecec',
                  color: feedback.ok ? '#15803d' : '#b91c1c',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <span>{feedback.msg}</span>
                {feedback.ok ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleAdvance}
                  >
                    {stationIdx + 1 >= stations.length
                      ? 'פתיחת הכספת הסופית!'
                      : 'לתחנה הבאה'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 'victory' ? (
          <div style={{ textAlign: 'center', padding: '16px 8px' }}>
            <Trophy size={60} color="#b8862d" />
            <h2 style={{ margin: '12px 0 8px', color: '#15803d' }}>
              {data.victoryMessage}
            </h2>
            <p style={{ fontSize: '1.1rem' }}>
              זמן סיום: <strong>{formatTime(elapsedSeconds)}</strong>
            </p>
            <div className="word-bank-box" style={{ fontSize: '1.25rem' }}>
              קוד הכספת שנאסף: {collectedCodes.join('')} (יעד: {data.finalVaultCode})
            </div>
            <button
              type="button"
              className="btn btn-gold"
              onClick={handleRestart}
              style={{ marginTop: 12 }}
            >
              <RotateCcw size={18} />
              <span>הפעלה מחדש</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
