import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, XCircle, RotateCcw, ArrowLeft, Info } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Button, Card, CardHeader, ErrorState, PageHeader, PageLoader } from '../../components/ui.jsx';
import { cn, timeAgo, plural } from '../../lib/utils.js';

export default function QuizPage() {
  const { id, stageId } = useParams();
  const key = `/api/courses/${id}/quiz/${stageId}`;
  const { user } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { data, isLoading, error, refetch } = useGet(key);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  const submit = useMutation({
    mutationFn: (payload) => post(`${key}/attempts`, payload),
    onSuccess: (res) => {
      setResult(res.attempt);
      invalidate(key, `/api/courses/${id}`, '/api/me', '/api/leaderboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { course, stage, quiz, attempts, best } = data;
  const questions = quiz.questions;
  const unanswered = questions.filter((q) => answers[q.id] === undefined).length;
  const isStudent = user.role === 'student';

  function reset() {
    setAnswers({});
    setResult(null);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ to: `/courses/${id}`, label: course.title }} eyebrow={`${stage.code} · ${stage.title}`} title={quiz.title} subtitle={`${plural(questions.length, 'question')} · self-check, attempt it as many times as you like`} />

      {result && (
        <Card className={cn('mb-6 p-5', result.percent >= 70 ? 'border-emerald-200 bg-emerald-50' : result.percent >= 40 ? 'border-amber-200 bg-amber-50' : 'border-rose-200 bg-rose-50')}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-3xl font-semibold tabular-nums text-slate-900">{result.percent}%</div>
              <div className="text-sm text-slate-700">{result.correct} of {result.total} correct. {result.percent === 100 ? 'Perfect.' : result.percent >= 70 ? 'Solid.' : 'Worth another look at the material, then try again.'}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" icon={RotateCcw} onClick={reset}>Try again</Button>
              <Button to={`/courses/${id}`} icon={ArrowLeft}>Back to course</Button>
            </div>
          </div>
        </Card>
      )}

      {!isStudent && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm text-violet-900"><Info className="h-4 w-4" /> Preview only. Teachers cannot submit attempts.</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          {questions.map((q, qi) => {
            const chosen = answers[q.id];
            const r = result?.results[qi];
            return (
              <Card key={q.id} className="p-5">
                <div className="mb-3 flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">{qi + 1}</span>
                  <p className="text-sm font-medium text-slate-900">{q.text}</p>
                </div>
                <div className="space-y-2">
                  {q.options.map((opt, oi) => {
                    const isChosen = chosen === oi;
                    const isCorrect = r && r.correctIndex === oi;
                    const isWrongChoice = r && isChosen && !r.correct;
                    return (
                      <label
                        key={oi}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                          !r && (isChosen ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'),
                          r && isCorrect && 'border-emerald-400 bg-emerald-50 text-emerald-900',
                          r && isWrongChoice && 'border-rose-300 bg-rose-50 text-rose-900',
                          r && !isCorrect && !isWrongChoice && 'border-slate-200 text-slate-500',
                          r && 'cursor-default'
                        )}
                      >
                        <input type="radio" name={q.id} className="h-4 w-4 text-indigo-600 focus:ring-indigo-500" checked={isChosen || false} disabled={!!r} onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))} />
                        <span className="flex-1">{opt}</span>
                        {r && isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                        {r && isWrongChoice && <XCircle className="h-4 w-4 text-rose-500" />}
                      </label>
                    );
                  })}
                </div>
                {r && r.explanation && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600"><span className="font-medium text-slate-800">Why: </span>{r.explanation}</p>}
              </Card>
            );
          })}

          {!result && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-sm text-slate-600">{unanswered === 0 ? 'All answered.' : `${unanswered} unanswered — blank answers count as wrong.`}</span>
              <Button size="lg" loading={submit.isPending} disabled={!isStudent} onClick={() => submit.mutate({ answers: questions.map((q) => (answers[q.id] === undefined ? null : answers[q.id])) })}>
                Submit answers
              </Button>
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Your attempts" subtitle={best ? `Best ${best.bestPercent}% · ${plural(best.attempts, 'attempt')}` : 'None yet'} />
            {attempts.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Your first attempt marks this module's quiz as done, whatever the score.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                    <span className="text-slate-500">{timeAgo(a.at)}</span>
                    <span className="font-medium tabular-nums text-slate-900">{a.correct}/{a.total} · {a.percent}%</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="px-1 text-xs text-slate-500">Quizzes are not gates. You can move on whatever you score, but a module only counts as complete once its quiz has been attempted.</p>
        </aside>
      </div>
    </div>
  );
}
