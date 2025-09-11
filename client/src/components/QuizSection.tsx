import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle, XCircle, Clock, Target, TrendingUp } from "lucide-react";

interface QuizQuestion {
  id: string;
  questionId: number;
  chapter: string;
  question: string;
  difficulty: number;
  choices: string[];
}

interface QuizSession {
  sessionId: string;
  questions: QuizQuestion[];
}

interface AnswerResult {
  id: string;
  isCorrect: boolean;
  correctAnswer: number;
  explanation: string;
}

interface QuizSectionProps {
  onScoreUpdate: (score: number) => void;
  adaptiveQuizAreas?: { chapter: string; difficulty: number; accuracy: number }[];
}

export function QuizSection({ onScoreUpdate, adaptiveQuizAreas }: QuizSectionProps) {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [userAnswers, setUserAnswers] = useState<{ questionId: string; answer: number; isCorrect: boolean; timeSpent: number }[]>([]);
  const [questionStartTime, setQuestionStartTime] = useState(Date.now());
  const [quizSession, setQuizSession] = useState<QuizSession | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [quizResult, setQuizResult] = useState<any>(null);

  // Start quiz session
  const startQuizMutation = useMutation({
    mutationFn: async () => {
      if (adaptiveQuizAreas && adaptiveQuizAreas.length > 0) {
        // Start adaptive quiz targeting weak areas
        const response = await apiRequest('POST', '/api/quiz/adaptive', { 
          weakAreas: adaptiveQuizAreas,
          totalQuestions: 10
        });
        return response.json();
      } else {
        // Start regular quiz
        const response = await apiRequest('POST', '/api/quiz/start', { totalQuestions: 10 });
        return response.json();
      }
    },
    onSuccess: (data: QuizSession) => {
      setQuizSession(data);
      setCurrentQuestionIndex(0);
      setUserAnswers([]);
      setQuestionStartTime(Date.now());
      onScoreUpdate(0);
    }
  });

  // Submit answer
  const submitAnswerMutation = useMutation({
    mutationFn: async ({ questionId, userAnswer, timeSpent }: { questionId: string; userAnswer: number; timeSpent: number }) => {
      const response = await apiRequest('POST', '/api/quiz/answer', {
        sessionId: quizSession?.sessionId,
        questionId,
        userAnswer,
        timeSpent
      });
      return response.json();
    },
    onSuccess: (result: AnswerResult) => {
      const timeSpent = Math.round((Date.now() - questionStartTime) / 1000);
      const newAnswer = {
        questionId: currentQuestion?.id || '',
        answer: selectedAnswer || 0,
        isCorrect: result.isCorrect,
        timeSpent
      };
      
      setUserAnswers(prev => [...prev, newAnswer]);
      setShowExplanation(true);
      
      // Update score
      const newScore = [...userAnswers, newAnswer].filter(a => a.isCorrect).length;
      onScoreUpdate(newScore);
    }
  });

  // Complete quiz
  const completeQuizMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const response = await apiRequest('POST', `/api/quiz/${sessionId}/complete`, {});
      return response.json();
    },
    onSuccess: (result) => {
      setQuizResult(result);
      setShowCompleteModal(true);
    }
  });

  // Sync questions (run once on component mount)
  const { data: syncResult } = useQuery({
    queryKey: ['/api/questions/sync'],
    queryFn: async () => {
      const response = await apiRequest('POST', '/api/questions/sync', {});
      return response.json();
    },
    refetchOnMount: false,
    staleTime: Infinity
  });

  // Start quiz automatically after sync
  useEffect(() => {
    if (syncResult && !quizSession && !startQuizMutation.isPending) {
      startQuizMutation.mutate();
    }
  }, [syncResult, quizSession, startQuizMutation]);

  const currentQuestion = quizSession?.questions[currentQuestionIndex];
  const progress = quizSession ? ((currentQuestionIndex + (showExplanation ? 1 : 0)) / quizSession.questions.length) * 100 : 0;
  const correctAnswers = userAnswers.filter(a => a.isCorrect).length;
  const incorrectAnswers = userAnswers.filter(a => !a.isCorrect).length;
  const averageTime = userAnswers.length > 0 
    ? Math.round(userAnswers.reduce((sum, a) => sum + a.timeSpent, 0) / userAnswers.length) 
    : 0;

  const handleAnswerSelect = (answerIndex: number) => {
    if (showExplanation) return;
    setSelectedAnswer(answerIndex);
  };

  const handleSubmitAnswer = () => {
    if (!currentQuestion || selectedAnswer === null) return;
    
    const timeSpent = Math.round((Date.now() - questionStartTime) / 1000);
    submitAnswerMutation.mutate({
      questionId: currentQuestion.id,
      userAnswer: selectedAnswer,
      timeSpent
    });
  };

  const handleNextQuestion = () => {
    if (!quizSession) return;
    
    setSelectedAnswer(null);
    setShowExplanation(false);
    
    if (currentQuestionIndex + 1 >= quizSession.questions.length) {
      // Complete quiz
      completeQuizMutation.mutate(quizSession.sessionId);
    } else {
      setCurrentQuestionIndex(prev => prev + 1);
      setQuestionStartTime(Date.now());
    }
  };

  const handleRestartQuiz = () => {
    setShowCompleteModal(false);
    setQuizResult(null);
    startQuizMutation.mutate();
  };

  const getDifficultyStars = (difficulty: number) => (
    <div className="flex space-x-1">
      {Array(5).fill(0).map((_, i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full ${i < difficulty ? 'bg-accent' : 'bg-muted'}`}
        />
      ))}
    </div>
  );

  if (startQuizMutation.isPending || !quizSession) {
    return (
      <div className="space-y-8">
        <Card className="p-6">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading quiz questions...</p>
          </div>
        </Card>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="space-y-8">
        <Card className="p-6">
          <div className="text-center">
            <p className="text-muted-foreground">No questions available. Please try again.</p>
            <Button onClick={() => startQuizMutation.mutate()} className="mt-4">
              Reload Quiz
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Quiz Progress Bar */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Math Quiz Progress</h2>
          <span className="text-sm text-muted-foreground">
            Question <span data-testid="current-question">{currentQuestionIndex + 1}</span> of{' '}
            <span data-testid="total-questions">{quizSession.questions.length}</span>
          </span>
        </div>
        <Progress value={progress} className="h-3" data-testid="progress-bar" />
        <div className="flex justify-between text-xs text-muted-foreground mt-2">
          <span>Started</span>
          <span>In Progress</span>
          <span>Complete</span>
        </div>
      </Card>

      {/* Current Question Card */}
      <Card className="question-fade-in">
        <CardContent className="p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-medium">
              {currentQuestion.chapter}
            </div>
            {getDifficultyStars(currentQuestion.difficulty)}
            <span className="text-sm text-muted-foreground">
              Difficulty: {currentQuestion.difficulty}/5
            </span>
          </div>
          
          <div className="mb-8">
            <h3 className="text-2xl font-semibold text-foreground leading-relaxed" data-testid="question-text">
              {currentQuestion.question}
            </h3>
          </div>

          {/* Multiple Choice Options */}
          <div className="grid gap-4">
            {currentQuestion.choices.map((choice, index) => {
              const isSelected = selectedAnswer === index + 1;
              const isCorrect = showExplanation && submitAnswerMutation.data?.correctAnswer === index + 1;
              const isIncorrect = showExplanation && selectedAnswer === index + 1 && !submitAnswerMutation.data?.isCorrect;
              
              let buttonClass = "choice-hover bg-muted/30 hover:bg-muted/50 border border-border rounded-lg p-4 text-left transition-all duration-200 flex items-center space-x-4 group";
              
              if (isCorrect) {
                buttonClass = "bg-secondary text-secondary-foreground rounded-lg p-4 text-left flex items-center space-x-4";
              } else if (isIncorrect) {
                buttonClass = "bg-destructive text-destructive-foreground rounded-lg p-4 text-left flex items-center space-x-4";
              } else if (isSelected) {
                buttonClass += " bg-primary/10 border-primary";
              }

              return (
                <button
                  key={index}
                  className={buttonClass}
                  onClick={() => handleAnswerSelect(index + 1)}
                  disabled={showExplanation}
                  data-testid={`choice-${String.fromCharCode(65 + index)}`}
                >
                  <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center font-semibold ${
                    isCorrect ? 'bg-secondary-foreground text-secondary border-secondary-foreground' :
                    isIncorrect ? 'bg-destructive-foreground text-destructive border-destructive-foreground' :
                    isSelected ? 'border-primary bg-card text-primary' : 
                    'bg-card border-border text-foreground group-hover:border-primary'
                  }`}>
                    {String.fromCharCode(65 + index)}
                  </div>
                  <span className="text-lg">{choice}</span>
                </button>
              );
            })}
          </div>

          {/* Answer Explanation */}
          {showExplanation && submitAnswerMutation.data && (
            <div className={`mt-6 p-4 rounded-lg border ${
              submitAnswerMutation.data.isCorrect 
                ? 'bg-secondary/10 border-secondary/20' 
                : 'bg-destructive/10 border-destructive/20'
            }`} data-testid="answer-explanation">
              <div className="flex items-start space-x-3">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center mt-0.5 ${
                  submitAnswerMutation.data.isCorrect ? 'bg-secondary' : 'bg-destructive'
                }`}>
                  {submitAnswerMutation.data.isCorrect ? (
                    <CheckCircle className="w-4 h-4 text-secondary-foreground" />
                  ) : (
                    <XCircle className="w-4 h-4 text-destructive-foreground" />
                  )}
                </div>
                <div>
                  <h4 className={`font-semibold mb-2 ${
                    submitAnswerMutation.data.isCorrect ? 'text-secondary' : 'text-destructive'
                  }`}>
                    {submitAnswerMutation.data.isCorrect ? 'Correct!' : 'Incorrect'}
                  </h4>
                  <p className="text-foreground text-sm leading-relaxed">
                    {submitAnswerMutation.data.explanation}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-between items-center mt-8">
            <button 
              className="px-4 py-2 text-muted-foreground hover:text-foreground transition-colors"
              onClick={handleNextQuestion}
              disabled={!showExplanation}
              data-testid="skip-question"
            >
              Skip Question
            </button>
            <div className="space-x-3">
              <Button 
                variant="secondary" 
                disabled={currentQuestionIndex === 0}
                data-testid="previous-question"
              >
                Previous
              </Button>
              {!showExplanation ? (
                <Button 
                  onClick={handleSubmitAnswer}
                  disabled={selectedAnswer === null || submitAnswerMutation.isPending}
                  data-testid="submit-answer"
                >
                  {submitAnswerMutation.isPending ? 'Submitting...' : 'Submit Answer'}
                </Button>
              ) : (
                <Button 
                  onClick={handleNextQuestion}
                  disabled={completeQuizMutation.isPending}
                  data-testid="next-question"
                >
                  {currentQuestionIndex + 1 >= quizSession.questions.length ? 'Complete Quiz' : 'Next Question'}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats During Quiz */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 text-center">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <CheckCircle className="w-5 h-5 text-secondary" />
            <div className="text-2xl font-bold text-secondary" data-testid="correct-answers">{correctAnswers}</div>
          </div>
          <div className="text-sm text-muted-foreground">Correct</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <XCircle className="w-5 h-5 text-destructive" />
            <div className="text-2xl font-bold text-destructive" data-testid="incorrect-answers">{incorrectAnswers}</div>
          </div>
          <div className="text-sm text-muted-foreground">Incorrect</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <Clock className="w-5 h-5 text-accent" />
            <div className="text-2xl font-bold text-accent" data-testid="average-time">{averageTime}s</div>
          </div>
          <div className="text-sm text-muted-foreground">Avg Time</div>
        </Card>
      </div>

      {/* Quiz Complete Modal */}
      <Dialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
        <DialogContent className="max-w-lg" data-testid="quiz-complete-modal">
          <DialogHeader>
            <div className="text-center">
              <div className="w-16 h-16 bg-secondary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-secondary text-2xl">🎉</span>
              </div>
              <DialogTitle className="text-2xl font-bold text-foreground mb-2">Quiz Complete!</DialogTitle>
              <p className="text-muted-foreground mb-6">Great job on completing your adaptive math quiz.</p>
            </div>
          </DialogHeader>
          
          {quizResult && (
            <>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-secondary" data-testid="final-score">
                    {quizResult.correctAnswers}/{quizResult.totalQuestions}
                  </div>
                  <div className="text-sm text-muted-foreground">Final Score</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-accent" data-testid="total-time">
                    {Math.floor(quizResult.totalTime / 60)}:{(quizResult.totalTime % 60).toString().padStart(2, '0')}
                  </div>
                  <div className="text-sm text-muted-foreground">Total Time</div>
                </div>
              </div>
              
              <div className="space-y-3">
                <Button 
                  className="w-full" 
                  onClick={() => setShowCompleteModal(false)}
                  data-testid="view-analytics"
                >
                  View Detailed Analytics
                </Button>
                <Button 
                  variant="secondary"
                  className="w-full" 
                  data-testid="practice-weak-areas"
                >
                  Practice Weak Areas
                </Button>
                <Button 
                  variant="outline"
                  className="w-full" 
                  onClick={handleRestartQuiz}
                  data-testid="take-another-quiz"
                >
                  Take Another Quiz
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
