import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const questions = pgTable("questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  questionId: integer("question_id").notNull(),
  chapter: text("chapter").notNull(),
  question: text("question").notNull(),
  difficulty: integer("difficulty").notNull(),
  choices: jsonb("choices").notNull().$type<string[]>(),
  correctAnswer: integer("correct_answer").notNull(),
});

export const quizSessions = pgTable("quiz_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  startTime: timestamp("start_time").defaultNow(),
  endTime: timestamp("end_time"),
  totalQuestions: integer("total_questions").notNull(),
  correctAnswers: integer("correct_answers").default(0),
  isCompleted: boolean("is_completed").default(false),
});

export const userAnswers = pgTable("user_answers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => quizSessions.id),
  questionId: varchar("question_id").notNull().references(() => questions.id),
  userAnswer: integer("user_answer").notNull(),
  isCorrect: boolean("is_correct").notNull(),
  timeSpent: integer("time_spent"), // in seconds
  answeredAt: timestamp("answered_at").defaultNow(),
});

export const performanceAnalytics = pgTable("performance_analytics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  chapter: text("chapter").notNull(),
  difficulty: integer("difficulty").notNull(),
  totalAttempts: integer("total_attempts").default(0),
  correctAttempts: integer("correct_attempts").default(0),
  averageTime: integer("average_time").default(0),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const insertQuestionSchema = createInsertSchema(questions).omit({
  id: true,
});

export const insertQuizSessionSchema = createInsertSchema(quizSessions).omit({
  id: true,
  startTime: true,
});

export const insertUserAnswerSchema = createInsertSchema(userAnswers).omit({
  id: true,
  answeredAt: true,
  isCorrect: true,
});

export const insertPerformanceAnalyticsSchema = createInsertSchema(performanceAnalytics).omit({
  id: true,
  lastUpdated: true,
});

export type Question = typeof questions.$inferSelect;
export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type QuizSession = typeof quizSessions.$inferSelect;
export type InsertQuizSession = z.infer<typeof insertQuizSessionSchema>;
export type UserAnswer = typeof userAnswers.$inferSelect;
export type InsertUserAnswer = z.infer<typeof insertUserAnswerSchema>;
export type PerformanceAnalytics = typeof performanceAnalytics.$inferSelect;
export type InsertPerformanceAnalytics = z.infer<typeof insertPerformanceAnalyticsSchema>;

// Types for API responses
export type QuizQuestionResponse = {
  id: string;
  questionId: number;
  chapter: string;
  question: string;
  difficulty: number;
  choices: string[];
};

export type QuizResultResponse = {
  sessionId: string;
  totalQuestions: number;
  correctAnswers: number;
  totalTime: number;
  accuracy: number;
  performanceByChapter: {
    chapter: string;
    accuracy: number;
    averageTime: number;
  }[];
  weakAreas: {
    chapter: string;
    difficulty: number;
    accuracy: number;
  }[];
};

export type AdaptiveQuizRequest = {
  weakAreas: {
    chapter: string;
    difficulty: number;
    accuracy: number;
  }[];
  previousQuestions: number[];
};
