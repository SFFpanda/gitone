import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { stashPreload } from '../api/preload';
import { grade, type Graded } from './grade';
import { lessonById } from './lessons';
import { scoreLesson } from './progress';
import { useProgress } from './useProgress';
import type { Question, Step } from './types';
import '../pages/pages.css';
import './learn.css';

/**
 * A unit that is a symbol sits against the number; a word gets a space.
 * Writing "77.4 %" where a student expects "77.4%" is the kind of detail
 * that makes a page look machine-made.
 */
function formatAnswer(value: number, unit?: string): string {
  const n = Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(1);
  if (!unit) return n;
  return unit === '%' ? `${n}%` : `${n} ${unit}`;
}

/** One step: prose, optional live figures, optional question. */
function StepCard({
  step,
  index,
  lessonId,
  answered,
  onAnswer,
}: {
  step: Step;
  index: number;
  lessonId: string;
  answered: { given: string; verdict: Graded['verdict'] } | undefined;
  onAnswer: (stepId: string, given: string, verdict: Graded['verdict']) => void;
}) {
  const [draft, setDraft] = useState('');
  const [result, setResult] = useState<Graded | null>(null);
  const [revealed, setRevealed] = useState(false);

  // Readouts are functions, so they recompute from the engine on render
  // rather than being baked in when the lesson was written.
  const rows = useMemo(() => step.readout?.() ?? [], [step]);

  const show = result ?? (answered ? { verdict: answered.verdict, answer: '' } : null);

  function submit(given: string) {
    if (!step.question || !given.trim()) return;
    const graded = grade(step.question, given);
    setResult(graded);
    setRevealed(true);
    onAnswer(step.id, given, graded.verdict);
  }

  function openSetup() {
    if (!step.setup) return;
    stashPreload(step.setup.simulatorId, step.setup.params);
    window.open(step.setup.path, '_blank', 'noopener');
  }

  return (
    <section className="step">
      <header>
        <span className="stepnum">{index + 1}</span>
        <h2>{step.title}</h2>
      </header>

      {step.body.map((p) => (
        <p key={p.slice(0, 40)}>{p}</p>
      ))}

      {step.setup ? (
        <p>
          <button className="openbtn" onClick={openSetup}>
            {step.setup.label} ↗
          </button>
          <small className="opennote">Opens in a new tab with these settings already loaded.</small>
        </p>
      ) : null}

      {rows.length ? (
        <div className="figures">
          {rows.map((r) => (
            <div key={r.label}>
              <span>{r.label}</span>
              <b>{r.value}</b>
              {r.hint ? <small>{r.hint}</small> : null}
            </div>
          ))}
        </div>
      ) : null}

      {step.question ? (
        <QuestionBox
          question={step.question}
          lessonId={lessonId}
          stepId={step.id}
          draft={draft}
          setDraft={setDraft}
          onSubmit={submit}
          result={result}
          revealed={revealed || !!answered}
          previous={answered}
          verdict={show?.verdict}
        />
      ) : null}
    </section>
  );
}

function QuestionBox({
  question,
  stepId,
  draft,
  setDraft,
  onSubmit,
  result,
  revealed,
  previous,
  verdict,
}: {
  question: Question;
  lessonId: string;
  stepId: string;
  draft: string;
  setDraft: (v: string) => void;
  onSubmit: (given: string) => void;
  result: Graded | null;
  revealed: boolean;
  previous: { given: string; verdict: Graded['verdict'] } | undefined;
  verdict: Graded['verdict'] | undefined;
}) {
  const label =
    verdict === 'right' ? 'Correct' : verdict === 'close' ? 'Close' : verdict === 'wrong' ? 'Not quite' : '';

  const chosen = result ? draft : previous?.given;

  return (
    <div className={`question ${verdict ?? ''}`}>
      <p className="prompt">{question.prompt}</p>

      {question.kind === 'choice' ? (
        <div className="choices">
          {question.choices?.map((c) => (
            <button
              key={c.id}
              className={chosen === c.id ? 'picked' : undefined}
              aria-pressed={chosen === c.id}
              disabled={revealed}
              onClick={() => {
                setDraft(c.id);
                onSubmit(c.id);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      ) : (
        <form
          className="valueform"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(draft);
          }}
        >
          <input
            type="number"
            step="any"
            inputMode="decimal"
            value={revealed && previous && !result ? previous.given : draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={revealed}
            placeholder="Your prediction"
            aria-label={question.prompt}
            id={`answer-${stepId}`}
          />
          {question.unit ? <span className="unit">{question.unit}</span> : null}
          <button type="submit" disabled={revealed || !draft.trim()}>
            Check
          </button>
        </form>
      )}

      {revealed ? (
        <div className="feedback">
          <p className="verdictline">
            <b>{label}</b>
            {question.kind === 'value' ? (
              <span>
                {' — the model gives '}
                {formatAnswer(Number(question.resolve().value), question.unit)}.
              </span>
            ) : null}
          </p>
          <p>{question.because}</p>
        </div>
      ) : (
        <p className="nudge">Commit to an answer before you look. A guess you had to make is the one you remember.</p>
      )}
    </div>
  );
}

export default function LessonPlayer() {
  const { lessonId = '' } = useParams();
  const lesson = lessonById(lessonId);
  const { progress, record, reset } = useProgress();

  if (!lesson) {
    return (
      <div className="band wrap">
        <h1>No such lesson</h1>
        <p className="sub">
          <a href="#/learn">← Back to Learn</a>
        </p>
      </div>
    );
  }

  const questionIds = lesson.steps.filter((s) => s.question).map((s) => s.id);
  const mine = progress[lesson.id];
  const score = scoreLesson(mine, questionIds);

  return (
    <div className="sim lesson">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb">
            <a href="#/learn">← All lessons</a>
          </p>
          <h1>{lesson.title}</h1>
          <p className="sub">{lesson.blurb}</p>
          <div className="lessonmeta">
            <span>{lesson.system}</span>
            <span>{lesson.minutes} min</span>
            <span>
              {score.right} of {score.total} correct
            </span>
            {score.answered > 0 ? (
              <button className="resetbtn" onClick={() => reset(lesson.id)}>
                Start again
              </button>
            ) : null}
          </div>
          {score.answered > 0 ? (
            <div className="lessonbar big" aria-hidden="true">
              <span style={{ width: `${(score.right / Math.max(1, score.total)) * 100}%` }} />
            </div>
          ) : null}
        </div>
      </header>

      <div className="wrap lessonbody">
        {lesson.steps.map((step, i) => (
          <StepCard
            key={step.id}
            step={step}
            index={i}
            lessonId={lesson.id}
            answered={mine?.[step.id]}
            onAnswer={(stepId, given, verdict) => record(lesson.id, stepId, { given, verdict })}
          />
        ))}

        <section className="step takeaway">
          <header>
            <span className="stepnum">✓</span>
            <h2>The one thing to take away</h2>
          </header>
          <p>{lesson.takeaway}</p>
          {score.complete ? (
            <p className="done">
              Every question answered correctly. <a href="#/learn">Back to the lessons</a>
            </p>
          ) : (
            <p className="mutedline">
              {score.total - score.right} question{score.total - score.right === 1 ? '' : 's'} still to get
              right. Wrong answers stay wrong until you start the lesson again — which is the point.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
