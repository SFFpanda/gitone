import { lessons, questionCount } from '../learn/lessons';
import { scoreLesson } from '../learn/progress';
import { useProgress } from '../learn/useProgress';
import './pages.css';
import '../learn/learn.css';

export default function Learn() {
  const { progress } = useProgress();

  const scored = lessons.map((lesson) => ({
    lesson,
    score: scoreLesson(
      progress[lesson.id],
      lesson.steps.filter((s) => s.question).map((s) => s.id),
    ),
  }));

  const done = scored.filter((x) => x.score.complete).length;
  const started = scored.filter((x) => x.score.answered > 0 && !x.score.complete).length;
  const systems = [...new Set(lessons.map((x) => x.system))];

  return (
    <div>
      <header className="band surface">
        <div className="wrap">
          <h1>Learn</h1>
          <p className="sub">
            Guided routes through the simulators. Each one takes a single idea and walks it to the point where
            it explains something clinical — and asks you to predict the answer before it shows you.
          </p>
          <p className="sub">
            Nothing here stores its own answers. Every question is marked by running the same model the
            simulator runs, so what you are checked against is the physiology, not a marking key.
          </p>
          {done + started > 0 ? (
            <p className="progressline">
              {done} finished{started > 0 ? `, ${started} in progress` : ''} of {lessons.length}.
            </p>
          ) : null}
        </div>
      </header>

      <div className="band wrap">
        {systems.map((sys) => (
          <section key={sys} className="group">
            <h2>{sys}</h2>
            <div className="cards">
              {scored
                .filter((x) => x.lesson.system === sys)
                .map(({ lesson, score }) => (
                  <a key={lesson.id} className="card ready lessoncard" href={`#/learn/${lesson.id}`}>
                    <h3>{lesson.title}</h3>
                    <p>{lesson.blurb}</p>
                    {score.answered > 0 ? (
                      <div className="lessonbar" aria-hidden="true">
                        <span style={{ width: `${(score.right / Math.max(1, score.total)) * 100}%` }} />
                      </div>
                    ) : null}
                    <footer>
                      <span className="model">
                        {lesson.minutes} min · {questionCount(lesson)} questions
                      </span>
                      <span className={`tag ${score.complete ? 'ready' : 'planned'}`}>
                        {score.complete
                          ? 'Finished'
                          : score.answered > 0
                            ? `${score.right}/${score.total}`
                            : 'Start'}
                      </span>
                    </footer>
                  </a>
                ))}
            </div>
          </section>
        ))}

        <section className="group">
          <h2>How it works</h2>
          <div className="cards">
            <div className="card">
              <h3>Predict, then run</h3>
              <p>
                Every question asks for your answer before the model gives its own. Getting it wrong is the
                useful part — a prediction you had to commit to is what makes the correction stick.
              </p>
            </div>
            <div className="card">
              <h3>Marked by the model</h3>
              <p>
                The right answer is worked out by running the engine when you submit, not looked up. A lesson
                therefore cannot drift out of date, and a change to a model that would break one is caught by
                the test suite rather than by you.
              </p>
            </div>
            <div className="card">
              <h3>Your work is kept</h3>
              <p>
                Progress is saved in this browser whether or not you have an account. Sign in and it is merged
                into your account rather than replaced, so nothing done beforehand is lost.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
