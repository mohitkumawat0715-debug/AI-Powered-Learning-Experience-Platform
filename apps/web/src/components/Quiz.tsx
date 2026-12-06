'use client';

import * as React from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { QuizQuestionItem } from '@/lib/types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

interface QuizProps {
  title: string;
  questions: QuizQuestionItem[];
  onPass?: (score: number, total: number) => void;
}

export function Quiz({ title, questions, onPass }: QuizProps) {
  const [answers, setAnswers] = React.useState<Record<string, number>>({});
  const [submitted, setSubmitted] = React.useState(false);

  const correctCount = questions.reduce(
    (sum, q) => (answers[q.id] === q.correctOptionIndex ? sum + 1 : sum),
    0,
  );
  const percent =
    questions.length > 0
      ? Math.round((correctCount / questions.length) * 100)
      : 0;
  const passed = percent >= 70;

  const handleSubmit = () => {
    setSubmitted(true);
    if (passed && onPass) {
      onPass(correctCount, questions.length);
    }
  };

  const handleReset = () => {
    setAnswers({});
    setSubmitted(false);
  };

  return (
    <Card className="border-border">
      <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border">
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Answer all {questions.length} multiple-choice questions (70% to pass)
          </p>
        </div>
        {submitted && (
          <Badge variant={passed ? 'success' : 'destructive'}>
            Score: {correctCount}/{questions.length} ({percent}%)
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        {questions.map((question, qIndex) => {
          const selected = answers[question.id];
          const isCorrect = selected === question.correctOptionIndex;

          return (
            <div
              key={question.id}
              className="space-y-3 rounded-lg border border-border p-4"
            >
              <p className="font-medium text-foreground">
                {qIndex + 1}. {question.questionText}
              </p>

              <div className="space-y-2">
                {question.options.map((option, optIdx) => {
                  const isSelected = selected === optIdx;
                  const isRightAnswer = optIdx === question.correctOptionIndex;

                  let stateClass =
                    'border-border hover:bg-accent/70 text-foreground';
                  if (submitted) {
                    if (isRightAnswer) {
                      stateClass =
                        'border-emerald-500 bg-emerald-500/10 text-foreground';
                    } else if (isSelected && !isRightAnswer) {
                      stateClass =
                        'border-rose-500 bg-rose-500/10 text-foreground';
                    }
                  } else if (isSelected) {
                    stateClass = 'border-primary bg-primary/10 text-foreground';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [question.id]: optIdx,
                        }))
                      }
                      className={`flex w-full items-center justify-between rounded-md border px-3.5 py-2.5 text-left text-sm transition-colors ${stateClass}`}
                    >
                      <span>{option}</span>
                      {submitted && isRightAnswer && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                      {submitted && isSelected && !isRightAnswer && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <p
                  className={`text-xs ${
                    isCorrect
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-muted-foreground'
                  }`}
                >
                  <strong>Explanation:</strong> {question.explanation}
                </p>
              )}
            </div>
          );
        })}

        <div className="flex items-center justify-end gap-3">
          {submitted ? (
            <Button variant="outline" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
              Retry Quiz
            </Button>
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={Object.keys(answers).length < questions.length}
            >
              Submit Answers
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
