import React, { useEffect, useState } from 'react';
import { Check, Gamepad2, Pencil, Sparkles, Trophy } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import { generateCoupleQuizQuestion } from '../services/gemini';
import type { MicroGameState } from '../types';

const SKETCH_WORDS = ['Coffee', 'Sunset', 'Heart', 'Umbrella', 'Moon', 'Airplane', 'Cat', 'Flower'];

export const MicroGamesPanel: React.FC = () => {
  const { lang, t, user, partner, space, setActiveModal, showToast } = useLove();
  const [game, setGame] = useState<MicroGameState | null>(null);
  const [busy, setBusy] = useState(false);
  const [guess, setGuess] = useState('');

  useEffect(() => {
    if (!space) return;
    return subscribeLiveDoc<MicroGameState>(space.config.spaceId, 'quiz', setGame);
  }, [space?.config.spaceId]);

  if (!user || !space) return null;

  const startAiQuiz = async () => {
    setBusy(true);
    try {
      const res = await generateCoupleQuizQuestion(
        {
          name: user.displayName,
          bio: user.bio,
          loveLanguage: user.loveLanguage,
          favoriteSong: user.favoriteSong,
          favoriteDrink: user.favoriteDrink,
          city: user.city
        },
        {
          name: partner?.displayName || 'Partner',
          bio: partner?.bio,
          loveLanguage: partner?.loveLanguage,
          favoriteSong: partner?.favoriteSong,
          favoriteDrink: partner?.favoriteDrink,
          city: partner?.city
        },
        space.memories.slice(0, 5).map((m) => m.title),
        lang
      );
      const next: MicroGameState = {
        id: `q_${Date.now().toString(36)}`,
        mode: 'trivia',
        question: res.question,
        options: res.options,
        correctIndex: res.correctIndex,
        creatorUid: user.uid,
        answers: {},
        scores: game?.scores || {},
        updatedAt: Date.now()
      };
      setGame(next);
      await saveLiveDoc(space.config.spaceId, 'quiz', next as unknown as Record<string, unknown>);
    } finally {
      setBusy(false);
    }
  };

  const startSketchGame = async () => {
    const word = SKETCH_WORDS[Math.floor(Math.random() * SKETCH_WORDS.length)];
    const next: MicroGameState = {
      id: `sk_${Date.now().toString(36)}`,
      mode: 'sketch',
      question: t.halo.sketchGuessPrompt,
      secretWord: word,
      creatorUid: user.uid,
      answers: {},
      scores: game?.scores || {},
      updatedAt: Date.now()
    };
    setGame(next);
    await saveLiveDoc(space.config.spaceId, 'quiz', next as unknown as Record<string, unknown>);
    setActiveModal('canvas');
  };

  const submitTriviaAnswer = async (idx: number) => {
    if (!game || game.answers[user.uid] !== undefined) return;
    const isRight = idx === game.correctIndex;
    const nextScores = {
      ...(game.scores || {}),
      [user.uid]: (Number(game.scores?.[user.uid]) || 0) + (isRight ? 1 : 0)
    };
    const next: MicroGameState = {
      ...game,
      answers: { ...(game.answers || {}), [user.uid]: idx },
      scores: nextScores,
      updatedAt: Date.now()
    };
    setGame(next);
    await saveLiveDoc(space.config.spaceId, 'quiz', next as unknown as Record<string, unknown>);
  };

  const submitSketchGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game || !guess.trim()) return;
    const match = guess.trim().toLowerCase() === (game.secretWord || '').toLowerCase();
    const nextScores = {
      ...(game.scores || {}),
      [user.uid]: (Number(game.scores?.[user.uid]) || 0) + (match ? 1 : 0)
    };
    const next: MicroGameState = {
      ...game,
      answers: { ...(game.answers || {}), [user.uid]: guess.trim() },
      scores: nextScores,
      updatedAt: Date.now()
    };
    setGame(next);
    setGuess('');
    await saveLiveDoc(space.config.spaceId, 'quiz', next as unknown as Record<string, unknown>);
    showToast(match ? '🎉 +1!' : t.halo.savedGuess);
  };

  const myScore = Number(game?.scores?.[user.uid]) || 0;
  const partnerScore = partner ? Number(game?.scores?.[partner.uid]) || 0 : 0;
  const myAnswer = game?.answers?.[user.uid];

  return (
    <div className="space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-[28px] p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-5 w-5 text-peachfx" />
          <div className="text-xs">
            <span className="font-semibold text-ink">{user.displayName}: {myScore}</span>
            <span className="mx-2 text-muted">·</span>
            <span className="font-semibold text-ink">{partner?.displayName || 'Partner'}: {partnerScore}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="games-new-quiz-btn"
            disabled={busy}
            onClick={() => void startAiQuiz()}
            className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{busy ? '…' : t.halo.newAiQuiz}</span>
          </button>
          <button
            type="button"
            onClick={() => void startSketchGame()}
            className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink"
          >
            <Pencil className="h-3.5 w-3.5 text-violetfx" />
            <span>{t.halo.startSketch}</span>
          </button>
        </div>
      </div>

      {game ? (
        <div className="glass-strong rounded-[32px] p-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-rosefx">
            <Gamepad2 className="h-4 w-4" />
            <span>{game.mode === 'trivia' ? t.halo.aiQuizLabel : t.halo.sketchLabel}</span>
          </div>
          <h3 className="mt-3 font-display text-2xl font-semibold text-ink">{game.question}</h3>

          {game.mode === 'trivia' && game.options && (
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {game.options.map((opt, idx) => {
                const picked = myAnswer === idx;
                const answered = myAnswer !== undefined;
                const isCorrect = idx === game.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => void submitTriviaAnswer(idx)}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-start text-xs font-semibold transition ${
                      answered && isCorrect
                        ? 'border-mintfx/50 bg-mintfx/15 text-ink'
                        : picked
                        ? 'border-rosefx/55 bg-rosefx/20 text-ink'
                        : 'surface-chip text-ink hover:border-rosefx/45'
                    }`}
                  >
                    <span>{opt}</span>
                    {answered && isCorrect && <Check className="h-4 w-4 text-mintfx" />}
                  </button>
                );
              })}
            </div>
          )}

          {game.mode === 'sketch' && (
            <div className="mt-4 space-y-3">
              {game.creatorUid === user.uid ? (
                <div className="surface-inset rounded-2xl p-4 text-center">
                  <p className="text-[11px] text-muted">{t.halo.drawThisWord}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-aurora">{game.secretWord}</p>
                  <button
                    type="button"
                    onClick={() => setActiveModal('canvas')}
                    className="btn-aurora mt-3 rounded-full px-5 py-2 text-xs font-semibold"
                  >
                    {t.halo.canvasTitle}
                  </button>
                </div>
              ) : (
                <form onSubmit={submitSketchGuess} className="flex gap-2">
                  <input
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    placeholder={t.halo.sketchGuessPrompt}
                    className="glass-input flex-1 rounded-full px-4 py-2 text-xs"
                  />
                  <button type="submit" className="btn-aurora rounded-full px-5 py-2 text-xs font-semibold">
                    {t.chat.send}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel rounded-[32px] p-10 text-center text-sm text-muted">
          {t.halo.gamesEmpty}
        </div>
      )}
    </div>
  );
};
