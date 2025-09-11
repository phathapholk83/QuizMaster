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
import { eq, and, sql, desc } from 'drizzle-orm';

// Database connection
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

const neonClient = neon(databaseUrl);
const db = drizzle(neonClient);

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
  
  // User Answers
  createUserAnswer(answer: InsertUserAnswer): Promise<UserAnswer>;
  getUserAnswersBySession(sessionId: string): Promise<UserAnswer[]>;
  
  // Performance Analytics
  updatePerformanceAnalytics(analytics: InsertPerformanceAnalytics): Promise<PerformanceAnalytics>;
  getPerformanceAnalytics(): Promise<PerformanceAnalytics[]>;
  getPerformanceByChapter(): Promise<{ chapter: string; accuracy: number; totalAttempts: number }[]>;
  getWeakAreas(): Promise<{ chapter: string; difficulty: number; accuracy: number }[]>;
}

export class DatabaseStorage implements IStorage {

  // Questions
  async createQuestion(insertQuestion: InsertQuestion): Promise<Question> {
    const [question] = await db.insert(questions).values({
      ...insertQuestion,
      id: randomUUID()
    }).returning();
    return question;
  }

  async getQuestionById(id: string): Promise<Question | undefined> {
    const [question] = await db.select().from(questions).where(eq(questions.id, id));
    return question;
  }

  async getRandomQuestions(count: number, excludeIds: number[] = []): Promise<Question[]> {
    let query = db.select().from(questions);
    
    if (excludeIds.length > 0) {
      query = query.where(sql`${questions.questionId} NOT IN (${sql.join(excludeIds, sql`, `)})`);
    }
    
    const allQuestions = await query;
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
}

export const storage = new DatabaseStorage();
