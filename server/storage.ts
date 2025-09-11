import { 
  type Question, 
  type InsertQuestion,
  type QuizSession,
  type InsertQuizSession,
  type UserAnswer,
  type InsertUserAnswer,
  type PerformanceAnalytics,
  type InsertPerformanceAnalytics,
  questions,
  quizSessions,
  userAnswers,
  performanceAnalytics
} from "@shared/schema";
import { randomUUID } from "crypto";
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { eq, and, sql, desc, gte, lte } from 'drizzle-orm';

// Database connection
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

const neonClient = neon(databaseUrl);
const db = drizzle(neonClient);

export type TimePeriod = 'all' | 'week' | 'month';

export interface IStorage {
  // Questions
  createQuestion(question: InsertQuestion): Promise<Question>;
  getQuestionById(id: string): Promise<Question | undefined>;
  getRandomQuestions(count: number, excludeIds?: number[]): Promise<Question[]>;
  getQuestionsByChapterAndDifficulty(chapter: string, difficulty: number, count: number): Promise<Question[]>;
  getAllQuestions(): Promise<Question[]>;
  
  // Quiz Sessions
  createQuizSession(session: InsertQuizSession): Promise<QuizSession>;
  getQuizSession(id: string): Promise<QuizSession | undefined>;
  updateQuizSession(id: string, updates: Partial<QuizSession>): Promise<QuizSession | undefined>;
  getRecentQuizSessions(limit: number): Promise<QuizSession[]>;
  
  // User Answers
  createUserAnswer(answer: InsertUserAnswer): Promise<UserAnswer>;
  getUserAnswersBySession(sessionId: string): Promise<UserAnswer[]>;
  
  // Performance Analytics
  updatePerformanceAnalytics(analytics: InsertPerformanceAnalytics): Promise<PerformanceAnalytics>;
  getPerformanceAnalytics(): Promise<PerformanceAnalytics[]>;
  getPerformanceByChapter(): Promise<{ chapter: string; accuracy: number; totalAttempts: number }[]>;
  getWeakAreas(): Promise<{ chapter: string; difficulty: number; accuracy: number }[]>;
  
  // Time-filtered analytics
  getTimeFilteredAnalytics(period: TimePeriod): Promise<{
    overallAccuracy: number;
    totalAttempts: number;
    averageTime: number;
    performanceByChapter: { chapter: string; accuracy: number; totalAttempts: number }[];
    weakAreas: { chapter: string; difficulty: number; accuracy: number }[];
    difficultyPerformance: { level: number; accuracy: number; attempts: number }[];
    improvementRate: number;
  }>;

  // Progress tracking methods
  calculateStudyStreak(): Promise<number>;
  getTotalTimeSpent(): Promise<number>;
  getStudyCalendarData(): Promise<{ date: string; sessions: number; totalTime: number; accuracy: number }[]>;
  getProgressMetrics(): Promise<{
    studyStreak: number;
    totalTimeSpent: number;
    questionsCompleted: number;
    overallProgress: number;
  }>;
}

export class DatabaseStorage implements IStorage {

  // Questions
  async createQuestion(insertQuestion: InsertQuestion): Promise<Question> {
    const [question] = await db.insert(questions).values({
      questionId: insertQuestion.questionId,
      chapter: insertQuestion.chapter,
      question: insertQuestion.question,
      difficulty: insertQuestion.difficulty,
      choices: insertQuestion.choices,
      correctAnswer: insertQuestion.correctAnswer
    }).returning();
    return question;
  }

  async getQuestionById(id: string): Promise<Question | undefined> {
    const [question] = await db.select().from(questions).where(eq(questions.id, id));
    return question;
  }

  async getRandomQuestions(count: number, excludeIds: number[] = []): Promise<Question[]> {
    let allQuestions: Question[];
    
    if (excludeIds.length > 0) {
      allQuestions = await db.select().from(questions)
        .where(sql`${questions.questionId} NOT IN (${sql.join(excludeIds, sql`, `)})`);
    } else {
      allQuestions = await db.select().from(questions);
    }
    
    const shuffled = allQuestions.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  async getQuestionsByChapterAndDifficulty(chapter: string, difficulty: number, count: number): Promise<Question[]> {
    const allQuestions = await db.select().from(questions)
      .where(and(eq(questions.chapter, chapter), eq(questions.difficulty, difficulty)));
    
    const shuffled = allQuestions.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  async getAllQuestions(): Promise<Question[]> {
    return await db.select().from(questions);
  }

  // Quiz Sessions
  async createQuizSession(insertSession: InsertQuizSession): Promise<QuizSession> {
    const [session] = await db.insert(quizSessions).values({
      ...insertSession,
      id: randomUUID(),
      startTime: new Date(),
      endTime: null,
      correctAnswers: 0,
      isCompleted: false
    }).returning();
    return session;
  }

  async getQuizSession(id: string): Promise<QuizSession | undefined> {
    const [session] = await db.select().from(quizSessions).where(eq(quizSessions.id, id));
    return session;
  }

  async updateQuizSession(id: string, updates: Partial<QuizSession>): Promise<QuizSession | undefined> {
    const [updated] = await db.update(quizSessions)
      .set(updates)
      .where(eq(quizSessions.id, id))
      .returning();
    return updated;
  }

  async getRecentQuizSessions(limit: number): Promise<QuizSession[]> {
    return await db.select()
      .from(quizSessions)
      .orderBy(desc(quizSessions.startTime))
      .limit(limit);
  }

  // User Answers
  async createUserAnswer(insertAnswer: InsertUserAnswer & { isCorrect: boolean }): Promise<UserAnswer> {
    const [answer] = await db.insert(userAnswers).values({
      ...insertAnswer,
      id: randomUUID(),
      timeSpent: insertAnswer.timeSpent ?? null,
      answeredAt: new Date()
    }).returning();
    return answer;
  }

  async getUserAnswersBySession(sessionId: string): Promise<UserAnswer[]> {
    return await db.select().from(userAnswers).where(eq(userAnswers.sessionId, sessionId));
  }

  // Performance Analytics
  async updatePerformanceAnalytics(insertAnalytics: InsertPerformanceAnalytics): Promise<PerformanceAnalytics> {
    // Try to find existing analytics for this chapter/difficulty combination
    const [existing] = await db.select().from(performanceAnalytics)
      .where(and(
        eq(performanceAnalytics.chapter, insertAnalytics.chapter),
        eq(performanceAnalytics.difficulty, insertAnalytics.difficulty)
      ));
    
    if (existing) {
      // Update existing analytics
      const [updated] = await db.update(performanceAnalytics)
        .set({
          totalAttempts: insertAnalytics.totalAttempts || existing.totalAttempts,
          correctAttempts: insertAnalytics.correctAttempts || existing.correctAttempts,
          averageTime: insertAnalytics.averageTime || existing.averageTime,
          lastUpdated: new Date()
        })
        .where(eq(performanceAnalytics.id, existing.id))
        .returning();
      return updated;
    } else {
      // Create new analytics
      const [analytics] = await db.insert(performanceAnalytics).values({
        ...insertAnalytics,
        id: randomUUID(),
        totalAttempts: insertAnalytics.totalAttempts || 0,
        correctAttempts: insertAnalytics.correctAttempts || 0,
        averageTime: insertAnalytics.averageTime || 0,
        lastUpdated: new Date()
      }).returning();
      return analytics;
    }
  }

  async getPerformanceAnalytics(): Promise<PerformanceAnalytics[]> {
    return await db.select().from(performanceAnalytics);
  }

  async getPerformanceByChapter(): Promise<{ chapter: string; accuracy: number; totalAttempts: number }[]> {
    const analytics = await db.select().from(performanceAnalytics);
    const byChapter = new Map<string, { total: number; correct: number }>();

    analytics.forEach(a => {
      const existing = byChapter.get(a.chapter) || { total: 0, correct: 0 };
      byChapter.set(a.chapter, {
        total: existing.total + (a.totalAttempts || 0),
        correct: existing.correct + (a.correctAttempts || 0)
      });
    });

    return Array.from(byChapter.entries()).map(([chapter, stats]) => ({
      chapter,
      accuracy: stats.total > 0 ? (stats.correct / stats.total) * 100 : 0,
      totalAttempts: stats.total
    }));
  }

  async getWeakAreas(): Promise<{ chapter: string; difficulty: number; accuracy: number }[]> {
    const analytics = await db.select().from(performanceAnalytics);
    
    return analytics
      .map(a => ({
        chapter: a.chapter,
        difficulty: a.difficulty,
        accuracy: (a.totalAttempts || 0) > 0 ? ((a.correctAttempts || 0) / (a.totalAttempts || 0)) * 100 : 0
      }))
      .filter(a => a.accuracy < 70) // Consider areas with < 70% accuracy as weak
      .sort((a, b) => a.accuracy - b.accuracy);
  }

  // Calculate date boundaries for time period filtering
  private getDateBoundaries(period: TimePeriod): { startDate: Date | null; endDate: Date } {
    const now = new Date();
    const endDate = now;
    let startDate: Date | null = null;

    switch (period) {
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'all':
      default:
        startDate = null; // No filtering for 'all'
        break;
    }

    return { startDate, endDate };
  }

  // Get time-filtered analytics by calculating directly from quiz sessions and user answers
  async getTimeFilteredAnalytics(period: TimePeriod): Promise<{
    overallAccuracy: number;
    totalAttempts: number;
    averageTime: number;
    performanceByChapter: { chapter: string; accuracy: number; totalAttempts: number }[];
    weakAreas: { chapter: string; difficulty: number; accuracy: number }[];
    difficultyPerformance: { level: number; accuracy: number; attempts: number }[];
    improvementRate: number;
  }> {
    const { startDate } = this.getDateBoundaries(period);

    // Get filtered quiz sessions
    const sessionsQuery = db.select().from(quizSessions).orderBy(desc(quizSessions.startTime));
    const allSessions = startDate 
      ? await sessionsQuery.where(and(
          gte(quizSessions.startTime, startDate),
          eq(quizSessions.isCompleted, true)
        ))
      : await sessionsQuery.where(eq(quizSessions.isCompleted, true));

    if (allSessions.length === 0) {
      return {
        overallAccuracy: 0,
        totalAttempts: 0,
        averageTime: 0,
        performanceByChapter: [],
        weakAreas: [],
        difficultyPerformance: [],
        improvementRate: 0
      };
    }

    const sessionIds = allSessions.map(s => s.id);
    
    // Get all answers for these sessions
    const allAnswers = await db.select({
      id: userAnswers.id,
      sessionId: userAnswers.sessionId,
      questionId: userAnswers.questionId,
      isCorrect: userAnswers.isCorrect,
      timeSpent: userAnswers.timeSpent,
      answeredAt: userAnswers.answeredAt
    }).from(userAnswers)
      .where(sql`${userAnswers.sessionId} IN (${sql.join(sessionIds, sql`, `)})`);

    // Get question details for performance analysis
    const questionIds = Array.from(new Set(allAnswers.map(a => a.questionId)));
    const allQuestions = await db.select().from(questions)
      .where(sql`${questions.id} IN (${sql.join(questionIds, sql`, `)})`);
    
    const questionMap = new Map(allQuestions.map(q => [q.id, q]));

    // Calculate overall metrics
    const totalAttempts = allAnswers.length;
    const correctAnswers = allAnswers.filter(a => a.isCorrect).length;
    const overallAccuracy = totalAttempts > 0 ? (correctAnswers / totalAttempts) * 100 : 0;
    const averageTime = totalAttempts > 0 
      ? allAnswers.reduce((sum, a) => sum + (a.timeSpent || 0), 0) / totalAttempts 
      : 0;

    // Calculate performance by chapter
    const chapterStats = new Map<string, { correct: number; total: number; totalTime: number }>();
    const difficultyStats = new Map<number, { correct: number; total: number }>();

    allAnswers.forEach(answer => {
      const question = questionMap.get(answer.questionId);
      if (question) {
        // Chapter stats
        const chapterStat = chapterStats.get(question.chapter) || { correct: 0, total: 0, totalTime: 0 };
        chapterStat.total += 1;
        chapterStat.totalTime += answer.timeSpent || 0;
        if (answer.isCorrect) chapterStat.correct += 1;
        chapterStats.set(question.chapter, chapterStat);

        // Difficulty stats
        const difficultyStat = difficultyStats.get(question.difficulty) || { correct: 0, total: 0 };
        difficultyStat.total += 1;
        if (answer.isCorrect) difficultyStat.correct += 1;
        difficultyStats.set(question.difficulty, difficultyStat);
      }
    });

    const performanceByChapter = Array.from(chapterStats.entries()).map(([chapter, stats]) => ({
      chapter,
      accuracy: stats.total > 0 ? (stats.correct / stats.total) * 100 : 0,
      totalAttempts: stats.total
    }));

    const difficultyPerformance = Array.from(difficultyStats.entries())
      .map(([level, stats]) => ({
        level,
        accuracy: stats.total > 0 ? (stats.correct / stats.total) * 100 : 0,
        attempts: stats.total
      }))
      .sort((a, b) => a.level - b.level);

    // Calculate weak areas (chapter + difficulty combinations with < 70% accuracy)
    const weakAreaStats = new Map<string, { chapter: string; difficulty: number; correct: number; total: number }>();
    
    allAnswers.forEach(answer => {
      const question = questionMap.get(answer.questionId);
      if (question) {
        const key = `${question.chapter}-${question.difficulty}`;
        const stat = weakAreaStats.get(key) || {
          chapter: question.chapter,
          difficulty: question.difficulty,
          correct: 0,
          total: 0
        };
        stat.total += 1;
        if (answer.isCorrect) stat.correct += 1;
        weakAreaStats.set(key, stat);
      }
    });

    const weakAreas = Array.from(weakAreaStats.values())
      .map(stat => ({
        chapter: stat.chapter,
        difficulty: stat.difficulty,
        accuracy: stat.total > 0 ? (stat.correct / stat.total) * 100 : 0
      }))
      .filter(area => area.accuracy < 70)
      .sort((a, b) => a.accuracy - b.accuracy);

    // Calculate improvement rate using actual historical data
    const improvementRate = await this.calculateImprovementRate(period, allSessions);

    return {
      overallAccuracy: Math.round(overallAccuracy * 10) / 10,
      totalAttempts,
      averageTime: Math.round(averageTime),
      performanceByChapter,
      weakAreas,
      difficultyPerformance,
      improvementRate
    };
  }

  // Calculate improvement rate by comparing recent vs previous performance
  private async calculateImprovementRate(period: TimePeriod, currentSessions: QuizSession[]): Promise<number> {
    if (currentSessions.length < 2) return 0;

    // Split sessions into recent and previous for comparison
    const midpoint = Math.floor(currentSessions.length / 2);
    const recentSessions = currentSessions.slice(0, midpoint);
    const previousSessions = currentSessions.slice(midpoint);

    if (recentSessions.length === 0 || previousSessions.length === 0) return 0;

    // Calculate accuracy for each period
    const recentAccuracy = recentSessions.reduce((sum, s) => {
      const sessionAccuracy = s.totalQuestions > 0 ? ((s.correctAnswers || 0) / s.totalQuestions) * 100 : 0;
      return sum + sessionAccuracy;
    }, 0) / recentSessions.length;

    const previousAccuracy = previousSessions.reduce((sum, s) => {
      const sessionAccuracy = s.totalQuestions > 0 ? ((s.correctAnswers || 0) / s.totalQuestions) * 100 : 0;
      return sum + sessionAccuracy;
    }, 0) / previousSessions.length;

    return Math.round(recentAccuracy - previousAccuracy);
  }

  // Calculate study streak - consecutive days with quiz sessions
  async calculateStudyStreak(): Promise<number> {
    const completedSessions = await db.select({
      startTime: quizSessions.startTime
    })
    .from(quizSessions)
    .where(eq(quizSessions.isCompleted, true))
    .orderBy(desc(quizSessions.startTime));

    if (completedSessions.length === 0) return 0;

    // Get unique dates (YYYY-MM-DD format)
    const studyDates = Array.from(new Set(
      completedSessions
        .map(s => s.startTime?.toISOString().split('T')[0])
        .filter(Boolean) as string[]
    )).sort((a, b) => b.localeCompare(a)); // Most recent first

    if (studyDates.length === 0) return 0;

    let streak = 0;
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    // Check if there's activity today or yesterday (to maintain streak)
    let currentDate = studyDates.includes(today) ? today : (studyDates.includes(yesterday) ? yesterday : null);
    
    if (!currentDate) return 0;

    // Count consecutive days backwards
    const currentDateObj = new Date(currentDate);
    
    for (let i = 0; i < studyDates.length; i++) {
      const expectedDate = new Date(currentDateObj);
      expectedDate.setDate(expectedDate.getDate() - i);
      const expectedDateStr = expectedDate.toISOString().split('T')[0];
      
      if (studyDates.includes(expectedDateStr)) {
        streak++;
      } else {
        break;
      }
    }

    return streak;
  }

  // Get total time spent across all sessions
  async getTotalTimeSpent(): Promise<number> {
    const result = await db.select({
      totalTime: sql<number>`COALESCE(SUM(${userAnswers.timeSpent}), 0)`
    }).from(userAnswers);
    
    return result[0]?.totalTime || 0;
  }

  // Get study calendar data for frontend visualization
  async getStudyCalendarData(): Promise<{ date: string; sessions: number; totalTime: number; accuracy: number }[]> {
    const sessions = await db.select()
      .from(quizSessions)
      .where(eq(quizSessions.isCompleted, true))
      .orderBy(desc(quizSessions.startTime));

    const calendarMap = new Map<string, { sessions: number; totalTime: number; totalQuestions: number; correctAnswers: number }>();

    for (const session of sessions) {
      if (!session.startTime) continue;
      
      const dateKey = session.startTime.toISOString().split('T')[0];
      const existing = calendarMap.get(dateKey) || { sessions: 0, totalTime: 0, totalQuestions: 0, correctAnswers: 0 };
      
      // Get answers for this session to calculate time
      const answers = await this.getUserAnswersBySession(session.id);
      const sessionTime = answers.reduce((sum, a) => sum + (a.timeSpent || 0), 0);
      
      calendarMap.set(dateKey, {
        sessions: existing.sessions + 1,
        totalTime: existing.totalTime + sessionTime,
        totalQuestions: existing.totalQuestions + session.totalQuestions,
        correctAnswers: existing.correctAnswers + (session.correctAnswers || 0)
      });
    }

    return Array.from(calendarMap.entries()).map(([date, data]) => ({
      date,
      sessions: data.sessions,
      totalTime: data.totalTime,
      accuracy: data.totalQuestions > 0 ? (data.correctAnswers / data.totalQuestions) * 100 : 0
    })).sort((a, b) => b.date.localeCompare(a.date)); // Most recent first
  }

  // Get consolidated progress metrics
  async getProgressMetrics(): Promise<{
    studyStreak: number;
    totalTimeSpent: number;
    questionsCompleted: number;
    overallProgress: number;
  }> {
    const [studyStreak, totalTimeSpent] = await Promise.all([
      this.calculateStudyStreak(),
      this.getTotalTimeSpent()
    ]);

    // Get total questions completed across all sessions
    const result = await db.select({
      questionsCompleted: sql<number>`COALESCE(COUNT(*), 0)`
    }).from(userAnswers);
    
    const questionsCompleted = result[0]?.questionsCompleted || 0;
    const totalQuestions = await db.select({ count: sql<number>`COUNT(*)` }).from(questions);
    const totalQuestionsCount = totalQuestions[0]?.count || 100;
    
    const overallProgress = Math.min(100, Math.round((questionsCompleted / totalQuestionsCount) * 100));

    return {
      studyStreak,
      totalTimeSpent,
      questionsCompleted,
      overallProgress
    };
  }
}

export const storage = new DatabaseStorage();
