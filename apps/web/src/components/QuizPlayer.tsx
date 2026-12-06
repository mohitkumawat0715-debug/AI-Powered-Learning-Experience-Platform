'use client';

import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, RotateCcw, Trophy, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { learningApi } from '@/lib/api';
import {
  CertificateRecord,
  QuizQuestionItem,
  QuizSubmissionResult,
  StudentQuizResponse,
} from '@/lib/types';
import { SkeletonBox } from './SkeletonLoader';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

interface QuizPlayerProps {
  lessonId: string;
  fallbackTitle?: string;
  fallbackQuestions?: QuizQuestionItem[];
  onPassed: (certificate: CertificateRecord | null) => void;
}

export function QuizPlayer({
  lessonId,
  fallbackTitle,
  fallbackQuestions,
  onPassed,
}: QuizPlayerProps) {
  const [selectedAnswers, setSelectedAnswers] = React.useState<
    Record<number, number>
  >({});
  const [result, setResult] = React.useState<QuizSubmissionResult | null>(null);

  React.useEffect(() => {
    setSelectedAnswers({});
    setResult(null);
  }, [lessonId]);

  const quizQuery = useQuery<StudentQuizResponse | null>({
    queryKey: ['quiz', 'lesson', lessonId],
    queryFn: async () => {
      try {
        return await learningApi.getLessonQuiz(lessonId);
      } catch {
        if (fallbackQuestions && fallbackQuestions.length > 0) {
          return {
            id: `fallback-${lessonId}`,
            lessonId,
            title: fallbackTitle ?? 'Lesson Checkpoint Quiz',
            questions: fallbackQuestions.map((q) => ({
              id: q.id,
              questionText: q.questionText,
              options: q.options,
            })),
          };
        }
        return null;
      }
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (payload: { quizId: string; answers: number[] }) => {
      if (payload.quizId.startsWith('fallback-') && fallbackQuestions) {
        let score = 0;
        const correctAnswers = fallbackQuestions.map((q, idx) => {
          const isCorrect = payload.answers[idx] === q.correctOptionIndex;
          if (isCorrect) score += 1;
          return {
            questionId: q.id,
            questionText: q.questionText,
            selectedOptionIndex: payload.answers[idx],
            correctOptionIndex: q.correctOptionIndex,
            isCorrect,
            explanation: q.explanation,
          };
        });
        const percentage = Math.round(
          (score / Math.max(fallbackQuestions.length, 1)) * 100,
        );
        return {
          attemptId: `local-${Date.now()}`,
          score,
          totalQuestions: fallbackQuestions.length,
          percentage,
          passed: percentage >= 70,
          correctAnswers,
          certificate: null,
        } satisfies QuizSubmissionResult;
      }
      return learningApi.submitQuiz(payload.quizId, payload.answers);
    },
    onSuccess: (submission) => {
      setResult(submission);
      if (submission.passed) {
        toast.success(
          `Quiz passed! You scored ${submission.score}/${submission.totalQuestions} (${submission.percentage}%).`,
        );
        onPassed(submission.certificate);
      } else {
        toast.error(
          `Scored ${submission.percentage}%. You need at least 70% to pass — review the explanations and retake!`,
        );
      }
    },
    onError: () => {
      toast.error('Failed to submit quiz. Please try again.');
    },
  });

  if (quizQuery.isLoading) {
    return (
      <Card className="p-6">
        <div className="space-y-4">
          <SkeletonBox className="h-6 w-1/2" />
          <SkeletonBox className="h-24 w-full" />
          <SkeletonBox className="h-24 w-full" />
        </div>
      </Card>
    );
  }

  const quiz = quizQuery.data;
  if (!quiz || quiz.questions.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        No quiz questions have been published for this lesson yet.
      </Card>
    );
  }

  const allAnswered =
    Object.keys(selectedAnswers).length === quiz.questions.length;

  const handleSubmit = () => {
    const answersArray = quiz.questions.map((_, idx) => selectedAnswers[idx]);
    submitMutation.mutate({ quizId: quiz.id, answers: answersArray });
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setResult(null);
  };

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-3 border-b border-border sm:flex-row sm:items-center">
        <div>
          <CardTitle>{quiz.title}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {quiz.questions.length} multiple-choice questions &bull; 70% required to pass
          </p>
        </div>
        {result && (
          <Badge variant={result.passed ? 'success' : 'destructive'} className="gap-1">
            {result.passed ? (
              <Trophy className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {result.passed ? 'PASSED' : 'FAILED'} &mdash; {result.score}/
            {result.totalQuestions} ({result.percentage}%)
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        {quiz.questions.map((question, qIdx) => {
          const graded = result?.correctAnswers.find(
            (item) => item.questionId === question.id,
          );
          const selected = selectedAnswers[qIdx];

          return (
            <fieldset
              key={question.id}
              className="space-y-3 rounded-lg border border-border p-4"
            >
              <legend className="px-1 text-sm font-semibold text-foreground">
                {qIdx + 1}. {question.questionText}
              </legend>

              <div className="space-y-2">
                {question.options.map((option, optIdx) => {
                  const isChecked = selected === optIdx;
                  const isCorrectOption =
                    graded !== undefined &&
                    graded.correctOptionIndex === optIdx;
                  const isWrongSelected =
                    graded !== undefined &&
                    isChecked &&
                    !graded.isCorrect;

                  let style = 'border-border hover:bg-accent/60';
                  if (graded) {
                    if (isCorrectOption) {
                      style = 'border-emerald-500 bg-emerald-500/10';
                    } else if (isWrongSelected) {
                      style = 'border-rose-500 bg-rose-500/10';
                    }
                  } else if (isChecked) {
                    style = 'border-primary bg-primary/10';
                  }

                  return (
                    <label
                      key={optIdx}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors ${style}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name={`question-${question.id}`}
                          checked={isChecked}
                          disabled={Boolean(result)}
                          onChange={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [qIdx]: optIdx,
                            }))
                          }
                          className="accent-primary"
                        />
                        <span>{option}</span>
                      </span>
                      {graded && isCorrectOption && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                      {graded && isWrongSelected && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      )}
                    </label>
                  );
                })}
              </div>

              {graded?.explanation && (
                <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  <strong className="text-foreground">Explanation:</strong>{' '}
                  {graded.explanation}
                </p>
              )}
            </fieldset>
          );
        })}

        <div className="flex items-center justify-end gap-3">
          {result ? (
            !result.passed && (
              <Button variant="outline" onClick={handleRetake}>
                <RotateCcw className="h-4 w-4" />
                Retake Quiz
              </Button>
            )
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={!allAnswered || submitMutation.isPending}
            >
              {submitMutation.isPending ? 'Grading...' : 'Submit Quiz'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
