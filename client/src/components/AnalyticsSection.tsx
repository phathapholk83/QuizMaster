import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { BarChart3, Target, Clock, TrendingUp, TrendingDown, Award, Download, FileDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface AnalyticsData {
  overallAccuracy: number;
  totalAttempts: number;
  averageTime: number;
  performanceByChapter: {
    chapter: string;
    accuracy: number;
    totalAttempts: number;
  }[];
  weakAreas: {
    chapter: string;
    difficulty: number;
    accuracy: number;
  }[];
  insights: string[];
  difficultyPerformance: {
    level: number;
    accuracy: number;
    attempts: number;
  }[];
  improvementRate: number;
}

// Add proper typing for quiz history data
interface QuizHistoryItem {
  sessionId: string;
  date: string;
  chapters: string[];
  score: string;
  accuracy: number;
  totalTime: number;
  questionsAnswered: number;
  isCompleted: boolean;
  improvement: number;
}

interface AnalyticsSectionProps {
  onStartAdaptiveQuiz?: (weakAreas: { chapter: string; difficulty: number; accuracy: number }[]) => void;
  onNavigateToSection?: (section: 'quiz' | 'analytics' | 'progress') => void;
}

export function AnalyticsSection({ onStartAdaptiveQuiz, onNavigateToSection }: AnalyticsSectionProps) {
  const chartRef = useRef<HTMLCanvasElement>(null);
  const [timePeriod, setTimePeriod] = useState<'all' | 'week' | 'month'>('all');
  const { toast } = useToast();

  const { data: analytics, isLoading, refetch } = useQuery<AnalyticsData>({
    queryKey: ['/api/analytics', timePeriod],
    queryFn: async () => {
      const response = await fetch(`/api/analytics?period=${timePeriod}`);
      if (!response.ok) {
        throw new Error('Failed to fetch analytics');
      }
      return response.json();
    },
    staleTime: 30000, // Cache for 30 seconds
  });

  // Fetch real quiz history data with proper typing
  const { data: quizHistory } = useQuery<QuizHistoryItem[]>({
    queryKey: ['/api/quiz/history'],
    staleTime: 60000, // Cache for 1 minute
  });

  // Adaptive quiz mutation
  const startAdaptiveQuizMutation = useMutation({
    mutationFn: async (weakAreas: { chapter: string; difficulty: number; accuracy: number }[]) => {
      const response = await apiRequest('POST', '/api/quiz/adaptive', {
        weakAreas,
        totalQuestions: 10
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Adaptive Quiz Started!",
        description: "Navigate to the Quiz section to begin your personalized practice session.",
      });
      if (onNavigateToSection) {
        onNavigateToSection('quiz');
      }
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: "Failed to start adaptive quiz. Please try again.",
        variant: "destructive",
      });
    }
  });

  // Generate report mutation with comprehensive data
  const generateReportMutation = useMutation({
    mutationFn: async () => {
      // Create comprehensive report with all available data
      const reportData = {
        analytics,
        quizHistory: quizHistory || [],
        generatedAt: new Date().toISOString(),
        timePeriod,
        summary: {
          overallAccuracy: analytics?.overallAccuracy || 0,
          totalAttempts: analytics?.totalAttempts || 0,
          averageTime: analytics?.averageTime || 0,
          improvementRate: analytics?.improvementRate || 0,
          weakAreasCount: analytics?.weakAreas?.length || 0,
          strongestChapter: analytics?.performanceByChapter
            ?.reduce((best, current) => 
              current.accuracy > (best?.accuracy || 0) ? current : best, 
              null as { chapter: string; accuracy: number } | null
            )?.chapter || 'None'
        },
        metadata: {
          reportType: 'Performance Analytics Report',
          timePeriodFilter: timePeriod,
          dataSourceVersion: '1.0'
        }
      };
      return reportData;
    },
    onSuccess: (reportData) => {
      downloadReport(reportData);
      toast({
        title: "Report Generated",
        description: "Your performance report has been downloaded successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate report. Please try again.",
        variant: "destructive",
      });
    }
  });

  // Use real improvement rate from analytics (calculated from historical data)
  const getImprovementRate = () => {
    if (!analytics) return 0;
    return analytics.improvementRate;
  };

  // Handle practice button click
  const handlePracticeNow = (area: { chapter: string; difficulty: number; accuracy: number }) => {
    if (onStartAdaptiveQuiz) {
      onStartAdaptiveQuiz([area]);
    } else {
      startAdaptiveQuizMutation.mutate([area]);
    }
  };

  // Handle time period change
  const handleTimePeriodChange = (value: string) => {
    setTimePeriod(value as 'all' | 'week' | 'month');
    refetch();
  };

  // Download report as JSON (could be enhanced to PDF)
  const downloadReport = (data: any) => {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `performance-report-${timePeriod}-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (analytics?.difficultyPerformance && chartRef.current) {
      import('chart.js/auto').then((Chart) => {
        const ctx = chartRef.current!.getContext('2d');
        if (!ctx) return;

        // Clear any existing chart
        Chart.Chart.getChart(ctx)?.destroy();

        new Chart.Chart(ctx, {
          type: 'bar',
          data: {
            labels: analytics.difficultyPerformance.map(d => `Level ${d.level}`),
            datasets: [{
              label: 'Accuracy %',
              data: analytics.difficultyPerformance.map(d => d.accuracy),
              backgroundColor: [
                'rgba(59, 130, 246, 0.6)',
                'rgba(16, 185, 129, 0.6)',
                'rgba(245, 158, 11, 0.6)',
                'rgba(239, 68, 68, 0.6)',
                'rgba(139, 92, 246, 0.6)'
              ],
              borderColor: [
                'rgb(59, 130, 246)',
                'rgb(16, 185, 129)',
                'rgb(245, 158, 11)',
                'rgb(239, 68, 68)',
                'rgb(139, 92, 246)'
              ],
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              y: {
                beginAtZero: true,
                max: 100,
                ticks: {
                  callback: function(value) {
                    return value + '%';
                  }
                }
              }
            },
            plugins: {
              legend: {
                display: false
              }
            }
          }
        });
      });
    }
  }, [analytics]);

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="h-24 bg-muted rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="space-y-8">
        <Card className="p-6">
          <div className="text-center">
            <p className="text-muted-foreground">No analytics data available. Complete a quiz to see your performance!</p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold text-foreground">Performance Analytics</h2>
        <div className="flex space-x-3">
          <Select value={timePeriod} onValueChange={handleTimePeriodChange}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Attempts</SelectItem>
              <SelectItem value="week">Last 7 Days</SelectItem>
              <SelectItem value="month">Last 30 Days</SelectItem>
            </SelectContent>
          </Select>
          <Button 
            onClick={() => generateReportMutation.mutate()}
            disabled={generateReportMutation.isPending || !analytics}
            data-testid="generate-report"
          >
            {generateReportMutation.isPending ? (
              <>
                <Download className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4 mr-2" />
                Generate Report
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Overall Performance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="analytics-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                <BarChart3 className="w-6 h-6 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-bold text-foreground" data-testid="overall-accuracy">
                  {analytics.overallAccuracy}%
                </div>
                <div className="text-sm text-muted-foreground">Overall Accuracy</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="analytics-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-secondary/10 rounded-lg flex items-center justify-center">
                <Target className="w-6 h-6 text-secondary" />
              </div>
              <div>
                <div className="text-2xl font-bold text-foreground" data-testid="questions-attempted">
                  {analytics.totalAttempts}
                </div>
                <div className="text-sm text-muted-foreground">Questions Attempted</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="analytics-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-accent/10 rounded-lg flex items-center justify-center">
                <Clock className="w-6 h-6 text-accent" />
              </div>
              <div>
                <div className="text-2xl font-bold text-foreground" data-testid="average-time">
                  {analytics.averageTime}s
                </div>
                <div className="text-sm text-muted-foreground">Avg Response Time</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="analytics-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-chart-5/10 rounded-lg flex items-center justify-center">
                <Award className="w-6 h-6 text-chart-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-foreground" data-testid="improvement-rate">
                  {getImprovementRate() > 0 ? '+' : ''}{getImprovementRate()}%
                </div>
                <div className="text-sm text-muted-foreground">Improvement Rate</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Performance by Topic and Difficulty Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Performance by Topic</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {analytics.performanceByChapter.map((topic, index) => {
              const colors = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
              const color = colors[index % colors.length];
              
              return (
                <div key={topic.chapter} className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className={`w-3 h-3 bg-${color} rounded-full`}></div>
                    <span className="text-foreground">{topic.chapter}</span>
                  </div>
                  <div className="flex items-center space-x-4">
                    <Progress value={topic.accuracy} className="w-32" />
                    <span className="text-sm font-medium text-foreground w-10">{Math.round(topic.accuracy)}%</span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Difficulty Level Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <canvas ref={chartRef} width="400" height="300"></canvas>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Adaptive Recommendations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Target className="w-5 h-5" />
            <span>Recommended Focus Areas</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              {analytics.weakAreas.slice(0, 2).map((area, index) => (
                <div key={`${area.chapter}-${area.difficulty}`} className="p-4 bg-accent/10 rounded-lg border-l-4 border-accent">
                  <h4 className="font-medium text-foreground mb-2">
                    {area.chapter} - Level {area.difficulty}
                  </h4>
                  <p className="text-sm text-muted-foreground mb-3">
                    You've achieved {Math.round(area.accuracy)}% accuracy in this area. 
                    {area.accuracy < 50 
                      ? ' Focus on fundamental concepts and basic practice problems.'
                      : ' Practice more complex problems to improve your skills.'
                    }
                  </p>
                  <Button 
                    size="sm" 
                    className="bg-accent hover:bg-accent/90"
                    onClick={() => handlePracticeNow(area)}
                    disabled={startAdaptiveQuizMutation.isPending}
                    data-testid={`practice-${area.chapter.replace(/\s+/g, '-').toLowerCase()}`}
                  >
                    {startAdaptiveQuizMutation.isPending ? 'Starting...' : 'Practice Now (10 Questions)'}
                  </Button>
                </div>
              ))}
            </div>
            
            <div className="space-y-4">
              {analytics.performanceByChapter
                .filter(p => p.accuracy > 85)
                .slice(0, 1)
                .map((strength) => (
                <div key={strength.chapter} className="p-4 bg-secondary/10 rounded-lg border-l-4 border-secondary">
                  <h4 className="font-medium text-foreground mb-2 flex items-center space-x-2">
                    <TrendingUp className="w-4 h-4" />
                    <span>Strength: {strength.chapter}</span>
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    Excellent work! You've mastered {Math.round(strength.accuracy)}% of {strength.chapter} problems across all levels.
                  </p>
                </div>
              ))}

              {/* AI-Generated Insights */}
              <div className="p-4 bg-primary/10 rounded-lg border-l-4 border-primary">
                <h4 className="font-medium text-foreground mb-2">📝 AI Insights</h4>
                <div className="space-y-2">
                  {analytics.insights.slice(0, 2).map((insight, index) => (
                    <p key={index} className="text-sm text-muted-foreground">
                      • {insight}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Recent Quiz History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Quiz History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Date</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Topics</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Score</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Time</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Improvement</th>
                </tr>
              </thead>
              <tbody>
                {quizHistory && Array.isArray(quizHistory) && quizHistory.length > 0 ? (
                  (quizHistory as any[]).slice(0, 5).map((session: any, index: number) => (
                    <tr key={session.sessionId} className="border-b border-muted/30">
                      <td className="py-3 px-4 text-foreground">
                        {new Date(session.date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: new Date(session.date).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex space-x-2 flex-wrap">
                          {session.chapters.slice(0, 3).map((chapter: string, topicIndex: number) => (
                            <span 
                              key={chapter}
                              className={`px-2 py-1 bg-chart-${(topicIndex % 5) + 1}/10 text-chart-${(topicIndex % 5) + 1} rounded text-xs`}
                            >
                              {chapter}
                            </span>
                          ))}
                          {session.chapters.length > 3 && (
                            <span className="px-2 py-1 bg-muted/20 text-muted-foreground rounded text-xs">
                              +{session.chapters.length - 3} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {session.score}
                        <span className="text-muted-foreground ml-1">
                          ({session.accuracy}%)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {Math.floor(session.totalTime / 60)}:{(session.totalTime % 60).toString().padStart(2, '0')}
                      </td>
                      <td className="py-3 px-4">
                        {session.improvement !== 0 ? (
                          <span className={`inline-flex items-center text-sm ${
                            session.improvement > 0 ? 'text-secondary' : 'text-destructive'
                          }`}>
                            {session.improvement > 0 ? (
                              <TrendingUp className="w-4 h-4 mr-1" />
                            ) : (
                              <TrendingDown className="w-4 h-4 mr-1" />
                            )}
                            {session.improvement > 0 ? '+' : ''}{session.improvement}%
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-muted-foreground">
                      No quiz history available. Complete a quiz to see your history!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
