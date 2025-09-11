import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { BarChart3, Target, Clock, TrendingUp, TrendingDown, Award } from "lucide-react";
import { useEffect, useRef } from "react";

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
}

export function AnalyticsSection() {
  const chartRef = useRef<HTMLCanvasElement>(null);

  const { data: analytics, isLoading } = useQuery<AnalyticsData>({
    queryKey: ['/api/analytics'],
    staleTime: 30000, // Cache for 30 seconds
  });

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
          <Select defaultValue="all">
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Attempts</SelectItem>
              <SelectItem value="week">Last 7 Days</SelectItem>
              <SelectItem value="month">Last 30 Days</SelectItem>
            </SelectContent>
          </Select>
          <Button data-testid="generate-report">
            Generate Report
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
                  +12%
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
                    data-testid={`practice-${area.chapter.replace(/\s+/g, '-').toLowerCase()}`}
                  >
                    Practice Now (10 Questions)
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
                <tr className="border-b border-muted/30">
                  <td className="py-3 px-4 text-foreground">Today</td>
                  <td className="py-3 px-4">
                    <div className="flex space-x-2">
                      {analytics.performanceByChapter.slice(0, 2).map((topic, index) => (
                        <span 
                          key={topic.chapter}
                          className={`px-2 py-1 bg-chart-${index + 1}/10 text-chart-${index + 1} rounded text-xs`}
                        >
                          {topic.chapter}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-medium text-foreground">
                    {Math.round((analytics.overallAccuracy / 100) * 10)}/10
                  </td>
                  <td className="py-3 px-4 text-muted-foreground">{analytics.averageTime * 10}s avg</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center text-secondary text-sm">
                      <TrendingUp className="w-4 h-4 mr-1" />
                      +5%
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
