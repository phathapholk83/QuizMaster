import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Calendar, Clock, Target, TrendingUp, Flame } from "lucide-react";

interface ProgressData {
  overallProgress: number;
  questionsCompleted: number;
  totalQuestions: number;
  performanceByChapter: {
    chapter: string;
    accuracy: number;
    totalAttempts: number;
  }[];
  topicMastery: {
    topic: string;
    overallAccuracy: number;
    difficultyLevels: {
      level: number;
      accuracy: number;
    }[];
  }[];
  studyStreak: number;
  timeSpent: number;
}

export function ProgressSection() {
  const { data: progress, isLoading } = useQuery<ProgressData>({
    queryKey: ['/api/progress'],
    staleTime: 30000, // Cache for 30 seconds
  });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array(3).fill(0).map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!progress) {
    return (
      <div className="space-y-8">
        <Card className="p-6">
          <div className="text-center">
            <p className="text-muted-foreground">No progress data available. Complete a quiz to track your learning journey!</p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold text-foreground">Learning Progress</h2>
        <div className="flex items-center space-x-3">
          <Flame className="w-5 h-5 text-accent" />
          <span className="text-sm text-muted-foreground">Study Streak:</span>
          <span className="text-2xl font-bold text-accent" data-testid="study-streak">
            {progress.studyStreak} days
          </span>
        </div>
      </div>

      {/* Progress Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardContent className="p-6 text-center">
            <Target className="w-8 h-8 text-primary mx-auto mb-2" />
            <div className="text-4xl font-bold text-primary mb-2" data-testid="overall-progress">
              {progress.overallProgress}%
            </div>
            <div className="text-sm text-muted-foreground mb-3">Overall Mastery</div>
            <Progress value={progress.overallProgress} className="h-2" />
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6 text-center">
            <TrendingUp className="w-8 h-8 text-secondary mx-auto mb-2" />
            <div className="text-4xl font-bold text-secondary mb-2" data-testid="questions-completed">
              {progress.questionsCompleted}
            </div>
            <div className="text-sm text-muted-foreground">Questions Completed</div>
            <div className="text-xs text-muted-foreground mt-1">
              out of {progress.totalQuestions} total
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6 text-center">
            <Clock className="w-8 h-8 text-accent mx-auto mb-2" />
            <div className="text-4xl font-bold text-accent mb-2" data-testid="time-spent">
              {Math.round(progress.timeSpent / 60)}h
            </div>
            <div className="text-sm text-muted-foreground">Time Spent Learning</div>
            <div className="text-xs text-muted-foreground mt-1">This month</div>
          </CardContent>
        </Card>
      </div>

      {/* Topic Mastery Progress */}
      <Card>
        <CardHeader>
          <CardTitle>Topic Mastery Progress</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {progress.topicMastery.map((topic, topicIndex) => {
            const colors = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
            const color = colors[topicIndex % colors.length];
            
            return (
              <div key={topic.topic} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-medium text-foreground">{topic.topic}</h4>
                  <span className="text-sm font-medium text-foreground">
                    {Math.round(topic.overallAccuracy)}%
                  </span>
                </div>
                
                <div className="grid grid-cols-5 gap-2">
                  {topic.difficultyLevels.map((level) => {
                    let bgColor = 'bg-muted';
                    let textColor = 'text-muted-foreground';
                    
                    if (level.accuracy >= 80) {
                      bgColor = `bg-${color}`;
                      textColor = 'text-white';
                    } else if (level.accuracy >= 60) {
                      bgColor = `bg-${color}/70`;
                      textColor = 'text-white';
                    } else if (level.accuracy > 0) {
                      bgColor = `bg-${color}/50`;
                      textColor = 'text-white';
                    }
                    
                    return (
                      <div key={level.level} className="space-y-1">
                        <div className={`w-full ${bgColor} h-6 rounded flex items-center justify-center ${textColor} text-xs font-medium`}>
                          L{level.level}
                        </div>
                        <div className={`text-center text-xs font-medium ${level.accuracy > 0 ? `text-${color}` : 'text-muted-foreground'}`}>
                          {level.accuracy}%
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Study Calendar */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Calendar className="w-5 h-5" />
            <span>Study Activity</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground mb-6">Track your daily practice sessions</div>
          
          <div className="grid grid-cols-7 gap-2 text-center text-xs text-muted-foreground mb-3">
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
            <div>Sun</div>
          </div>
          
          <div className="grid grid-cols-7 gap-2">
            {/* Sample calendar data - in real app would be based on actual activity */}
            {Array.from({ length: 35 }, (_, i) => {
              const intensity = Math.random();
              let bgColor = 'bg-muted/30';
              let textColor = 'text-muted-foreground';
              let value = '';
              
              if (intensity > 0.8) {
                bgColor = 'bg-primary';
                textColor = 'text-primary-foreground';
                value = '3';
              } else if (intensity > 0.6) {
                bgColor = 'bg-primary/70';
                textColor = 'text-white';
                value = '2';
              } else if (intensity > 0.4) {
                bgColor = 'bg-primary/50';
                textColor = 'text-white';
                value = '1';
              } else if (intensity > 0.2) {
                bgColor = 'bg-primary/30';
                value = '1';
              }
              
              return (
                <div 
                  key={i} 
                  className={`w-8 h-8 ${bgColor} rounded flex items-center justify-center text-xs ${textColor}`}
                  data-testid={`calendar-day-${i}`}
                >
                  {value}
                </div>
              );
            })}
          </div>
          
          <div className="flex items-center justify-between mt-4 text-xs text-muted-foreground">
            <span>Less</span>
            <div className="flex space-x-1">
              <div className="w-3 h-3 bg-muted/30 rounded-sm"></div>
              <div className="w-3 h-3 bg-primary/30 rounded-sm"></div>
              <div className="w-3 h-3 bg-primary/50 rounded-sm"></div>
              <div className="w-3 h-3 bg-primary/70 rounded-sm"></div>
              <div className="w-3 h-3 bg-primary rounded-sm"></div>
            </div>
            <span>More</span>
          </div>
        </CardContent>
      </Card>

      {/* Learning Insights */}
      <Card>
        <CardHeader>
          <CardTitle>Learning Insights</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="p-4 bg-secondary/10 rounded-lg border-l-4 border-secondary">
                <h4 className="font-medium text-foreground mb-2">🚀 Best Performance</h4>
                <p className="text-sm text-muted-foreground">
                  {progress.performanceByChapter
                    .sort((a, b) => b.accuracy - a.accuracy)[0]?.chapter || 'No data yet'} 
                  {progress.performanceByChapter.length > 0 && 
                    ` with ${Math.round(progress.performanceByChapter
                      .sort((a, b) => b.accuracy - a.accuracy)[0]?.accuracy)}% accuracy`
                  }
                </p>
              </div>
              
              <div className="p-4 bg-accent/10 rounded-lg border-l-4 border-accent">
                <h4 className="font-medium text-foreground mb-2">📈 Improvement Opportunity</h4>
                <p className="text-sm text-muted-foreground">
                  Focus on {progress.performanceByChapter
                    .sort((a, b) => a.accuracy - b.accuracy)[0]?.chapter || 'various topics'} 
                  to balance your skills across all math areas.
                </p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="p-4 bg-primary/10 rounded-lg border-l-4 border-primary">
                <h4 className="font-medium text-foreground mb-2">⏱️ Study Habit</h4>
                <p className="text-sm text-muted-foreground">
                  You've maintained a {progress.studyStreak}-day study streak! 
                  Keep up the consistent practice for best results.
                </p>
              </div>
              
              <div className="p-4 bg-chart-2/10 rounded-lg border-l-4 border-chart-2">
                <h4 className="font-medium text-foreground mb-2">🎯 Next Milestone</h4>
                <p className="text-sm text-muted-foreground">
                  {progress.overallProgress < 50 
                    ? 'Reach 50% overall mastery to unlock advanced difficulty levels.'
                    : progress.overallProgress < 80
                    ? 'You\'re doing great! Aim for 80% mastery to become a math expert.'
                    : 'Outstanding! You\'re well on your way to mathematical mastery.'
                  }
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
