import { 
  type Question, 
  type InsertQuestion,
  type QuizSession,
  type InsertQuizSession,
  type UserAnswer,
  type InsertUserAnswer,
  type PerformanceAnalytics,
  type InsertPerformanceAnalytics
} from "@shared/schema";
import { randomUUID } from "crypto";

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

export class MemStorage implements IStorage {
  private questions: Map<string, Question>;
  private quizSessions: Map<string, QuizSession>;
  private userAnswers: Map<string, UserAnswer>;
  private performanceAnalytics: Map<string, PerformanceAnalytics>;

  constructor() {
    this.questions = new Map();
    this.quizSessions = new Map();
    this.userAnswers = new Map();
    this.performanceAnalytics = new Map();
  }

  // Questions
  async createQuestion(insertQuestion: InsertQuestion): Promise<Question> {
    const id = randomUUID();
    const question: Question = { 
      ...insertQuestion, 
      id, 
      choices: insertQuestion.choices as string[] 
    };
    this.questions.set(id, question);
    return question;
  }

  async getQuestionById(id: string): Promise<Question | undefined> {
    return this.questions.get(id);
  }

  async getRandomQuestions(count: number, excludeIds: number[] = []): Promise<Question[]> {
    const allQuestions = Array.from(this.questions.values())
      .filter(q => !excludeIds.includes(q.questionId));
    
    const shuffled = allQuestions.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  async getQuestionsByChapterAndDifficulty(chapter: string, difficulty: number, count: number): Promise<Question[]> {
    const filtered = Array.from(this.questions.values())
      .filter(q => q.chapter === chapter && q.difficulty === difficulty);
    
    const shuffled = filtered.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  async getAllQuestions(): Promise<Question[]> {
    return Array.from(this.questions.values());
  }

  // Quiz Sessions
  async createQuizSession(insertSession: InsertQuizSession): Promise<QuizSession> {
    const id = randomUUID();
    const session: QuizSession = { 
      ...insertSession, 
      id,
      startTime: new Date(),
      endTime: null,
      correctAnswers: 0,
      isCompleted: false
    };
    this.quizSessions.set(id, session);
    return session;
  }

  async getQuizSession(id: string): Promise<QuizSession | undefined> {
    return this.quizSessions.get(id);
  }

  async updateQuizSession(id: string, updates: Partial<QuizSession>): Promise<QuizSession | undefined> {
    const session = this.quizSessions.get(id);
    if (!session) return undefined;
    
    const updated = { ...session, ...updates };
    this.quizSessions.set(id, updated);
    return updated;
  }

  // User Answers
  async createUserAnswer(insertAnswer: InsertUserAnswer & { isCorrect: boolean }): Promise<UserAnswer> {
    const id = randomUUID();
    const answer: UserAnswer = {
      sessionId: insertAnswer.sessionId,
      questionId: insertAnswer.questionId,
      userAnswer: insertAnswer.userAnswer,
      isCorrect: insertAnswer.isCorrect,
      timeSpent: insertAnswer.timeSpent ?? null,
      id,
      answeredAt: new Date()
    };
    this.userAnswers.set(id, answer);
    return answer;
  }

  async getUserAnswersBySession(sessionId: string): Promise<UserAnswer[]> {
    return Array.from(this.userAnswers.values())
      .filter(answer => answer.sessionId === sessionId);
  }

  // Performance Analytics
  async updatePerformanceAnalytics(insertAnalytics: InsertPerformanceAnalytics): Promise<PerformanceAnalytics> {
    const key = `${insertAnalytics.chapter}-${insertAnalytics.difficulty}`;
    const existing = this.performanceAnalytics.get(key);
    
    if (existing) {
      const updated: PerformanceAnalytics = {
        ...existing,
        totalAttempts: insertAnalytics.totalAttempts || existing.totalAttempts,
        correctAttempts: insertAnalytics.correctAttempts || existing.correctAttempts,
        averageTime: insertAnalytics.averageTime || existing.averageTime,
        lastUpdated: new Date()
      };
      this.performanceAnalytics.set(key, updated);
      return updated;
    } else {
      const id = randomUUID();
      const analytics: PerformanceAnalytics = {
        ...insertAnalytics,
        id,
        totalAttempts: insertAnalytics.totalAttempts || 0,
        correctAttempts: insertAnalytics.correctAttempts || 0,
        averageTime: insertAnalytics.averageTime || 0,
        lastUpdated: new Date()
      };
      this.performanceAnalytics.set(key, analytics);
      return analytics;
    }
  }

  async getPerformanceAnalytics(): Promise<PerformanceAnalytics[]> {
    return Array.from(this.performanceAnalytics.values());
  }

  async getPerformanceByChapter(): Promise<{ chapter: string; accuracy: number; totalAttempts: number }[]> {
    const analytics = Array.from(this.performanceAnalytics.values());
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
    const analytics = Array.from(this.performanceAnalytics.values());
    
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

export const storage = new MemStorage();
