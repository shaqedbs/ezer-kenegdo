import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  ArrowRight,
  Clock,
  RotateCcw,
  Shuffle,
  Users,
} from 'lucide-react';
import type { MaterialDocument, QuizData } from '../types/material';

interface InteractiveQuizPlayerProps {
  doc: MaterialDocument;
  onExitProjector: () => void;
}

const HEB_LETTERS = ['א', 'ב', 'ג', 'ד'];

export const InteractiveQuizPlayer: React.FC<InteractiveQuizPlayerProps> = ({
  doc,
  onExitProjector,
}) => {
  const quizData = doc.payload as QuizData;
  const questions = quizData.questions || [];

  const [teamCount, setTeamCount] = useState(2);
  const [scores, setScores] = useState([0, 0, 0, 0]);
  const [activeTeam, setActiveTeam] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [timerRunning, setTimerRunning] = useState(false);

  const isFinished = currentIndex >= questions.length;
  const currentQ = questions[currentIndex];

  useEffect(() => {
    if (!timerRunning || isFinished || selectedOption !== null) return;
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft, isFinished, selectedOption]);

  const handleSelectOption = (oi: number) => {
    if (selectedOption !== null || !currentQ) return;
    setSelectedOption(oi);
    setTimerRunning(false);
    if (oi === currentQ.correctIndex) {
      setScores((prev) =>
        prev.map((sc, idx) => (idx === activeTeam ? sc + 10 : sc)),
      );
      confetti({ particleCount: 55, spread: 70, origin: { y: 0.65 } });
    }
  };

  const handleNext = () => {
    setSelectedOption(null);
    setSecondsLeft(30);
    setActiveTeam((t) => (t + 1) % teamCount);
    setCurrentIndex((i) => i + 1);
  };

  const handleRandomQuestion = () => {
    if (questions.length <= 1) return;
    const next = Math.floor(Math.random() * questions.length);
    setSelectedOption(null);
    setSecondsLeft(30);
    setCurrentIndex(next);
  };

  const handleRestart = () => {
    setScores([0, 0, 0, 0]);
    setActiveTeam(0);
    setCurrentIndex(0);
    setSelectedOption(null);
    setSecondsLeft(30);
    setTimerRunning(false);
  };

  return (
    <div className="projector-shell">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          maxWidth: 960,
          width: '100%',
          marginInline: 'auto',
        }}
      >
        <button
          type="button"
          className="btn btn-sm"
          onClick={onExitProjector}
        >
          <ArrowRight size={16} />
          <span>חזרה למצב מורה</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}>
            <Users size={16} />
            <span>קבוצות:</span>
            <select
              value={teamCount}
              onChange={(e) => {
                setTeamCount(Number(e.target.value));
                setActiveTeam(0);
              }}
              style={{
                background: '#1e3a67',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: 8,
                padding: '4px 8px',
              }}
            >
              <option value={1}>קבוצה 1</option>
              <option value={2}>2 קבוצות</option>
              <option value={3}>3 קבוצות</option>
              <option value={4}>4 קבוצות</option>
            </select>
          </label>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setTimerRunning((r) => !r)}
          >
            <Clock size={16} />
            <span>{timerRunning ? `עצור (${secondsLeft}ש׳)` : `טיימר (${secondsLeft}ש׳)`}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleRandomQuestion}
          >
            <Shuffle size={16} />
            <span>שאלה אקראית</span>
          </button>
        </div>
      </div>

      <div style={{ textAlign: 'center', maxWidth: 960, width: '100%', marginInline: 'auto' }}>
        <h1 style={{ margin: '4px 0', fontSize: '1.75rem', color: '#fde68a' }}>
          {doc.title}
        </h1>
        <div style={{ fontSize: '0.95rem', opacity: 0.9 }}>{doc.subtitle}</div>
      </div>

      {/* Team Scoreboard */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${teamCount}, 1fr)`,
          gap: 10,
          maxWidth: 960,
          width: '100%',
          marginInline: 'auto',
        }}
      >
        {Array.from({ length: teamCount }).map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setActiveTeam(idx)}
            style={{
              borderRadius: 14,
              padding: '10px 12px',
              border:
                activeTeam === idx
                  ? '2.5px solid #f59e0b'
                  : '1.5px solid rgba(255,255,255,0.2)',
              background:
                activeTeam === idx
                  ? 'rgba(245, 158, 11, 0.22)'
                  : 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              קבוצה {HEB_LETTERS[idx] ?? idx + 1}׳
            </span>
            <strong style={{ fontSize: '1.5rem' }}>{scores[idx]}</strong>
          </button>
        ))}
      </div>

      <div className="projector-card">
        {isFinished ? (
          <div style={{ textAlign: 'center', padding: '18px 8px' }}>
            <Award size={56} color="#b8862d" />
            <h2 style={{ margin: '12px 0 8px' }}>כל הכבוד! החידון הסתיים</h2>
            <p style={{ fontSize: '1.1rem', color: '#475569' }}>
              {Array.from({ length: teamCount })
                .map((_, i) => `קבוצה ${HEB_LETTERS[i]}׳: ${scores[i]} נקודות`)
                .join('  •  ')}
            </p>
            {quizData.bonusTieBreaker ? (
              <div className="word-bank-box" style={{ marginTop: 14 }}>
                <div>
                  <strong>שובר שוויון:</strong> {quizData.bonusTieBreaker.question}
                </div>
                <div style={{ marginTop: 6, color: '#15803d' }}>
                  תשובה: {quizData.bonusTieBreaker.answer}
                </div>
              </div>
            ) : null}
            <button
              type="button"
              className="btn btn-gold"
              onClick={handleRestart}
              style={{ marginTop: 14 }}
            >
              <RotateCcw size={18} />
              <span>הפעל חידון מחדש</span>
            </button>
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.9rem',
                fontWeight: 700,
                color: '#475569',
                marginBottom: 10,
              }}
            >
              <span>
                שאלה {currentIndex + 1} מתוך {questions.length}
              </span>
              <span>תור: קבוצה {HEB_LETTERS[activeTeam]}׳</span>
            </div>

            <h2 style={{ margin: '0 0 18px', fontSize: '1.45rem', color: '#14294b' }}>
              {currentQ.question}
            </h2>

            <div style={{ display: 'grid', gap: 10 }}>
              {currentQ.options.map((opt, oi) => {
                const isRevealed = selectedOption !== null;
                const isCorrect = oi === currentQ.correctIndex;
                const isPicked = oi === selectedOption;

                let bg = '#f8fafc';
                let borderColor = '#cbd5e1';
                if (isRevealed && isCorrect) {
                  bg = '#dcfce7';
                  borderColor = '#15803d';
                } else if (isRevealed && isPicked && !isCorrect) {
                  bg = '#fee2e2';
                  borderColor = '#b91c1c';
                }

                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => handleSelectOption(oi)}
                    disabled={isRevealed}
                    style={{
                      textAlign: 'right',
                      padding: '14px 18px',
                      borderRadius: 12,
                      border: `2px solid ${borderColor}`,
                      background: bg,
                      fontSize: '1.08rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        background: '#14294b',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {HEB_LETTERS[oi]}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {selectedOption !== null ? (
              <div
                style={{
                  marginTop: 18,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 16px',
                  borderRadius: 12,
                  background:
                    selectedOption === currentQ.correctIndex
                      ? '#eaf8ee'
                      : '#fef4e2',
                }}
              >
                <div>
                  <strong
                    style={{
                      color:
                        selectedOption === currentQ.correctIndex
                          ? '#15803d'
                          : '#b45309',
                    }}
                  >
                    {selectedOption === currentQ.correctIndex
                      ? 'נכון מאוד! +10 נקודות'
                      : 'לא מדויק — התשובה הנכונה מודגשת בירוק.'}
                  </strong>
                  {currentQ.explanation ? (
                    <div style={{ fontSize: '0.92rem', marginTop: 4 }}>
                      {currentQ.explanation}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleNext}
                >
                  {currentIndex + 1 >= questions.length
                    ? 'סיכום ותוצאות'
                    : 'לשאלה הבאה'}
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
