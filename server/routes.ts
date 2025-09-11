import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { googleSheetsService } from "./services/googleSheets";
import { openAIService } from "./services/openai";
import { 
  insertQuestionSchema, 
  insertQuizSessionSchema, 
  insertUserAnswerSchema,
  type QuizQuestionResponse,
  type QuizResultResponse,
  type AdaptiveQuizRequest
} from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Initialize questions from Google Sheets
  app.post("/api/questions/sync", async (req, res) => {
    try {
      const questionsData = await googleSheetsService.fetchQuestions();
      
      for (const questionData of questionsData) {
        const validatedData = insertQuestionSchema.parse(questionData);
        await storage.createQuestion(validatedData);
      }
      
      res.json({ 
        message: `Synced ${questionsData.length} questions from Google Sheets`,
        count: questionsData.length 
      });
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to sync questions", 
        error: error.message 
      });
    }
  });

  // Start a new quiz session
  app.post("/api/quiz/start", async (req, res) => {
    try {
      const { totalQuestions = 10 } = req.body;
      
      // Ensure questions are loaded
      const allQuestions = await storage.getAllQuestions();
      if (allQuestions.length === 0) {
        // Auto-sync if no questions exist
        const questionsData = await googleSheetsService.fetchQuestions();
        for (const questionData of questionsData) {
          const validatedData = insertQuestionSchema.parse(questionData);
          await storage.createQuestion(validatedData);
        }
      }
      
      const session = await storage.createQuizSession({ totalQuestions });
      const questions = await storage.getRandomQuestions(totalQuestions);
      
      const questionResponses: QuizQuestionResponse[] = questions.map(q => ({
        id: q.id,
        questionId: q.questionId,
        chapter: q.chapter,
        question: q.question,
        difficulty: q.difficulty,
        choices: q.choices
      }));
      
      res.json({
        sessionId: session.id,
        questions: questionResponses
      });
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to start quiz", 
        error: error.message 
      });
    }
  });

  // Submit an answer
  app.post("/api/quiz/answer", async (req, res) => {
    try {
      if (process.env.NODE_ENV === 'development') {
        console.log("Received answer data:", JSON.stringify(req.body, null, 2));
      }
      const answerData = insertUserAnswerSchema.parse(req.body);
      if (process.env.NODE_ENV === 'development') {
        console.log("Parsed answer data:", JSON.stringify(answerData, null, 2));
      }
      const question = await storage.getQuestionById(answerData.questionId);
      
      if (!question) {
        return res.status(404).json({ message: "Question not found" });
      }
      
      const isCorrect = answerData.userAnswer === question.correctAnswer;
      const answer = await storage.createUserAnswer({
        sessionId: answerData.sessionId,
        questionId: answerData.questionId,
        userAnswer: answerData.userAnswer,
        timeSpent: answerData.timeSpent,
        isCorrect
      });
      
      // Update performance analytics
      await updatePerformanceAnalytics(question.chapter, question.difficulty, isCorrect, answerData.timeSpent || 0);
      
      res.json({
        id: answer.id,
        isCorrect,
        correctAnswer: question.correctAnswer,
        explanation: `The correct answer is choice ${question.correctAnswer}: ${question.choices[question.correctAnswer - 1]}`
      });
    } catch (error: any) {
      if (process.env.NODE_ENV === 'development') {
        console.log("Validation error:", error);
        console.log("Error details:", error.issues || error.errors || error.message);
      }
      res.status(400).json({ 
        message: "Invalid answer data", 
        error: process.env.NODE_ENV === 'development' ? error.message : 'Validation failed',
        details: process.env.NODE_ENV === 'development' ? (error.issues || error.errors || "No additional details") : undefined
      });
    }
  });

  // Complete quiz and get results
  app.post("/api/quiz/:sessionId/complete", async (req, res) => {
    try {
      const { sessionId } = req.params;
      const session = await storage.getQuizSession(sessionId);
      
      if (!session) {
        return res.status(404).json({ message: "Quiz session not found" });
      }
      
      const answers = await storage.getUserAnswersBySession(sessionId);
      const correctAnswers = answers.filter(a => a.isCorrect).length;
      const totalTime = answers.reduce((sum, a) => sum + (a.timeSpent || 0), 0);
      
      const updatedSession = await storage.updateQuizSession(sessionId, {
        correctAnswers,
        endTime: new Date(),
        isCompleted: true
      });
      
      // Get performance by chapter for this session
      const performanceByChapter = await getSessionPerformanceByChapter(answers);
      const weakAreas = await storage.getWeakAreas();
      
      const result: QuizResultResponse = {
        sessionId,
        totalQuestions: session.totalQuestions,
        correctAnswers,
        totalTime,
        accuracy: (correctAnswers / session.totalQuestions) * 100,
        performanceByChapter,
        weakAreas: weakAreas.slice(0, 5) // Top 5 weak areas
      };
      
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to complete quiz", 
        error: error.message 
      });
    }
  });

  // Get adaptive quiz based on weak areas
  app.post("/api/quiz/adaptive", async (req, res) => {
    try {
      const { weakAreas, previousQuestions = [], totalQuestions = 10 } = req.body as AdaptiveQuizRequest & { totalQuestions?: number };
      const allQuestions = await storage.getAllQuestions();
      
      // Create a quiz session first
      const session = await storage.createQuizSession({ totalQuestions });
      
      const adaptiveQuestions = await openAIService.generateAdaptiveQuestions(
        weakAreas,
        allQuestions.filter(q => !previousQuestions.includes(q.questionId)),
        totalQuestions
      );
      
      // Persist AI-generated questions to storage so they can be answered
      const persistedQuestions: QuizQuestionResponse[] = [];
      
      for (const adaptiveQuestion of adaptiveQuestions) {
        // Check if this is an AI-generated question (synthetic ID) or existing question
        if (adaptiveQuestion.id.startsWith('ai-')) {
          // This is an AI-generated question - persist it to storage
          const insertData = {
            questionId: adaptiveQuestion.questionId,
            chapter: adaptiveQuestion.chapter,
            question: adaptiveQuestion.question,
            difficulty: adaptiveQuestion.difficulty,
            choices: adaptiveQuestion.choices,
            correctAnswer: adaptiveQuestion.correctAnswer
          };
          
          const persistedQuestion = await storage.createQuestion(insertData);
          
          persistedQuestions.push({
            id: persistedQuestion.id,
            questionId: persistedQuestion.questionId,
            chapter: persistedQuestion.chapter,
            question: persistedQuestion.question,
            difficulty: persistedQuestion.difficulty,
            choices: persistedQuestion.choices
          });
        } else {
          // This is an existing question from fallback - use as-is
          persistedQuestions.push({
            id: adaptiveQuestion.id,
            questionId: adaptiveQuestion.questionId,
            chapter: adaptiveQuestion.chapter,
            question: adaptiveQuestion.question,
            difficulty: adaptiveQuestion.difficulty,
            choices: adaptiveQuestion.choices
          });
        }
      }
      
      res.json({ 
        sessionId: session.id,
        questions: persistedQuestions 
      });
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to generate adaptive quiz", 
        error: error.message 
      });
    }
  });

  // Get overall analytics with time-period filtering
  app.get("/api/analytics", async (req, res) => {
    try {
      const period = (req.query.period as string) || 'all';
      
      // Validate period parameter
      if (!['all', 'week', 'month'].includes(period)) {
        return res.status(400).json({ 
          message: "Invalid period parameter. Must be 'all', 'week', or 'month'" 
        });
      }

      // Get time-filtered analytics using the new storage method
      const analyticsData = await storage.getTimeFilteredAnalytics(period as 'all' | 'week' | 'month');
      
      // Get AI-generated insights based on performance data
      const performanceData = analyticsData.performanceByChapter.map(p => ({
        chapter: p.chapter,
        difficulty: 3, // Default difficulty for insights (could be enhanced)
        accuracy: p.accuracy,
        totalAttempts: p.totalAttempts
      }));
      
      const insights = performanceData.length > 0 
        ? await openAIService.analyzePerformanceInsights(performanceData)
        : ["Complete a few quizzes to get personalized insights!"];
      
      res.json({
        overallAccuracy: analyticsData.overallAccuracy,
        totalAttempts: analyticsData.totalAttempts,
        averageTime: analyticsData.averageTime,
        performanceByChapter: analyticsData.performanceByChapter,
        weakAreas: analyticsData.weakAreas,
        insights,
        difficultyPerformance: analyticsData.difficultyPerformance,
        improvementRate: analyticsData.improvementRate
      });
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to get analytics", 
        error: error.message 
      });
    }
  });

  // Get progress data
  app.get("/api/progress", async (req, res) => {
    try {
      const [performanceByChapter, performanceAnalytics, progressMetrics] = await Promise.all([
        storage.getPerformanceByChapter(),
        storage.getPerformanceAnalytics(),
        storage.getProgressMetrics()
      ]);
      
      // Calculate mastery by topic and difficulty
      const topicMastery = calculateTopicMastery(performanceAnalytics);
      
      const allQuestions = await storage.getAllQuestions();
      const totalQuestions = allQuestions.length || 100; // Use actual count from database
      
      res.json({
        overallProgress: progressMetrics.overallProgress,
        questionsCompleted: progressMetrics.questionsCompleted,
        totalQuestions,
        performanceByChapter,
        topicMastery,
        studyStreak: progressMetrics.studyStreak,
        timeSpent: Math.round(progressMetrics.totalTimeSpent / 60) // Convert seconds to minutes
      });
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to get progress data", 
        error: error.message 
      });
    }
  });

  // Get study calendar data
  app.get("/api/progress/calendar", async (req, res) => {
    try {
      const calendarData = await storage.getStudyCalendarData();
      res.json(calendarData);
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to get calendar data", 
        error: error.message 
      });
    }
  });

  // Get recent quiz history
  app.get("/api/quiz/history", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const sessions = await storage.getRecentQuizSessions(limit);
      
      const historyData = [];
      for (const session of sessions) {
        const answers = await storage.getUserAnswersBySession(session.id);
        const questionsAnswered = answers.length;
        
        // Get chapters covered in this session
        const chaptersSet = new Set<string>();
        for (const answer of answers) {
          const question = await storage.getQuestionById(answer.questionId);
          if (question) {
            chaptersSet.add(question.chapter);
          }
        }
        
        const totalTime = answers.reduce((sum, a) => sum + (a.timeSpent || 0), 0);
        const accuracy = questionsAnswered > 0 ? ((session.correctAnswers || 0) / questionsAnswered) * 100 : 0;
        
        // Calculate improvement by comparing with previous sessions (simple heuristic)
        const previousAccuracy: number = historyData.length > 0 ? historyData[historyData.length - 1].accuracy : accuracy;
        const improvement: number = accuracy - previousAccuracy;
        
        historyData.push({
          sessionId: session.id,
          date: session.startTime,
          chapters: Array.from(chaptersSet),
          score: `${session.correctAnswers || 0}/${questionsAnswered}`,
          accuracy: Math.round(accuracy),
          totalTime,
          questionsAnswered,
          isCompleted: session.isCompleted,
          improvement: Math.round(improvement)
        });
      }
      
      res.json(historyData);
    } catch (error: any) {
      res.status(500).json({ 
        message: "Failed to get quiz history", 
        error: error.message 
      });
    }
  });

  // Helper method to update performance analytics
  const updatePerformanceAnalytics = async (chapter: string, difficulty: number, isCorrect: boolean, timeSpent: number) => {
    const existing = await storage.getPerformanceAnalytics();
    const key = `${chapter}-${difficulty}`;
    const currentAnalytics = existing.find(p => `${p.chapter}-${p.difficulty}` === key);
    
    if (currentAnalytics) {
      const newTotalAttempts = (currentAnalytics.totalAttempts || 0) + 1;
      const newCorrectAttempts = (currentAnalytics.correctAttempts || 0) + (isCorrect ? 1 : 0);
      const newAverageTime = Math.round(((currentAnalytics.averageTime || 0) * (newTotalAttempts - 1) + timeSpent) / newTotalAttempts);
      
      await storage.updatePerformanceAnalytics({
        chapter,
        difficulty,
        totalAttempts: newTotalAttempts,
        correctAttempts: newCorrectAttempts,
        averageTime: newAverageTime
      });
    } else {
      await storage.updatePerformanceAnalytics({
        chapter,
        difficulty,
        totalAttempts: 1,
        correctAttempts: isCorrect ? 1 : 0,
        averageTime: timeSpent
      });
    }
  };

  const getSessionPerformanceByChapter = async (answers: any[]) => {
    const byChapter = new Map<string, { total: number; correct: number; time: number }>();
    
    for (const answer of answers) {
      const question = await storage.getQuestionById(answer.questionId);
      if (!question) continue;
      
      const existing = byChapter.get(question.chapter) || { total: 0, correct: 0, time: 0 };
      byChapter.set(question.chapter, {
        total: existing.total + 1,
        correct: existing.correct + (answer.isCorrect ? 1 : 0),
        time: existing.time + (answer.timeSpent || 0)
      });
    }
    
    return Array.from(byChapter.entries()).map(([chapter, stats]) => ({
      chapter,
      accuracy: Math.round((stats.correct / stats.total) * 100),
      averageTime: Math.round(stats.time / stats.total)
    }));
  };

  const calculateDifficultyPerformance = (analytics: any[]) => {
    const byDifficulty = new Map<number, { total: number; correct: number }>();
    
    analytics.forEach(a => {
      const existing = byDifficulty.get(a.difficulty) || { total: 0, correct: 0 };
      byDifficulty.set(a.difficulty, {
        total: existing.total + (a.totalAttempts || 0),
        correct: existing.correct + (a.correctAttempts || 0)
      });
    });
    
    return Array.from({ length: 5 }, (_, i) => {
      const level = i + 1;
      const stats = byDifficulty.get(level) || { total: 0, correct: 0 };
      return {
        level,
        accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
        attempts: stats.total
      };
    });
  };

  const calculateTopicMastery = (analytics: any[]) => {
    const topics = ['Ratio', 'Percentage', 'Negative Number', 'Mean Median Mode', 'Decimal'];
    
    return topics.map(topic => {
      const topicAnalytics = analytics.filter(a => a.chapter === topic);
      const difficultyLevels = Array.from({ length: 5 }, (_, i) => {
        const level = i + 1;
        const levelAnalytics = topicAnalytics.find(a => a.difficulty === level);
        const accuracy = levelAnalytics && levelAnalytics.totalAttempts > 0 
          ? Math.round((levelAnalytics.correctAttempts / levelAnalytics.totalAttempts) * 100)
          : 0;
        return { level, accuracy };
      });
      
      const overallAccuracy = topicAnalytics.length > 0
        ? Math.round(topicAnalytics.reduce((sum, a) => {
            return sum + (a.totalAttempts > 0 ? (a.correctAttempts / a.totalAttempts) * 100 : 0);
          }, 0) / topicAnalytics.length)
        : 0;
      
      return {
        topic,
        overallAccuracy,
        difficultyLevels
      };
    });
  };

  const httpServer = createServer(app);
  return httpServer;
}
