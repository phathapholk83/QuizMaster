import OpenAI from "openai";
import { type Question } from "@shared/schema";

// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_KEY || '' 
});

export class OpenAIService {
  async generateAdaptiveQuestions(
    weakAreas: { chapter: string; difficulty: number; accuracy: number }[],
    existingQuestions: Question[],
    count: number = 10
  ): Promise<Question[]> {
    if (!openai.apiKey) {
      console.warn('OpenAI API key not found. Using fallback question selection.');
      return this.fallbackAdaptiveSelection(weakAreas, existingQuestions, count);
    }

    try {
      const prompt = this.buildAdaptivePrompt(weakAreas, existingQuestions, count);
      
      const response = await openai.chat.completions.create({
        model: "gpt-5",
        messages: [
          {
            role: "system",
            content: "You are an expert math tutor who creates adaptive quiz questions based on student performance. Generate questions that target specific weak areas while maintaining appropriate difficulty progression."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        response_format: { type: "json_object" },
        temperature: 0.7
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      
      if (result.questions && Array.isArray(result.questions)) {
        return result.questions.map((q: any, index: number) => ({
          id: `ai-${Date.now()}-${index}`,
          questionId: 1000 + index, // Use high IDs to avoid conflicts
          chapter: q.chapter || 'Unknown',
          question: q.question || '',
          difficulty: Math.min(Math.max(q.difficulty || 1, 1), 5),
          choices: Array.isArray(q.choices) ? q.choices.slice(0, 4) : ['A', 'B', 'C', 'D'],
          correctAnswer: Math.min(Math.max(q.correctAnswer || 1, 1), 4)
        }));
      }
      
      return this.fallbackAdaptiveSelection(weakAreas, existingQuestions, count);
      
    } catch (error) {
      console.error('Error generating adaptive questions:', error);
      return this.fallbackAdaptiveSelection(weakAreas, existingQuestions, count);
    }
  }

  private buildAdaptivePrompt(
    weakAreas: { chapter: string; difficulty: number; accuracy: number }[],
    existingQuestions: Question[],
    count: number
  ): string {
    const weakAreasText = weakAreas
      .slice(0, 3) // Focus on top 3 weak areas
      .map(area => `${area.chapter} (Level ${area.difficulty}) - ${area.accuracy.toFixed(1)}% accuracy`)
      .join(', ');

    const chapterExamples = existingQuestions
      .slice(0, 5)
      .map(q => `Chapter: ${q.chapter}, Level ${q.difficulty}: "${q.question}"`)
      .join('\n');

    return `Based on student performance analysis, generate ${count} adaptive math questions targeting these weak areas: ${weakAreasText}.

For context, here are examples of existing questions:
${chapterExamples}

Requirements:
- Focus primarily on the weakest areas identified
- Create questions slightly easier than the student's current difficulty level to build confidence
- Include a mix of skill-building and application problems
- Ensure questions are educationally progressive
- Each question should have exactly 4 multiple choice options
- Provide clear, unambiguous correct answers

Return the response in JSON format:
{
  "questions": [
    {
      "chapter": "chapter name",
      "question": "question text",
      "difficulty": number (1-5),
      "choices": ["choice1", "choice2", "choice3", "choice4"],
      "correctAnswer": number (1-4),
      "explanation": "brief explanation of the solution"
    }
  ]
}`;
  }

  private fallbackAdaptiveSelection(
    weakAreas: { chapter: string; difficulty: number; accuracy: number }[],
    existingQuestions: Question[],
    count: number
  ): Question[] {
    if (weakAreas.length === 0) {
      // If no weak areas, return random questions
      return existingQuestions
        .sort(() => Math.random() - 0.5)
        .slice(0, count);
    }

    const adaptiveQuestions: Question[] = [];
    const usedQuestionIds = new Set<number>(); // Track questionId to prevent duplicates
    
    // Prioritize questions from weak areas
    for (const weakArea of weakAreas.slice(0, 3)) {
      const relevantQuestions = existingQuestions.filter(q => 
        q.chapter === weakArea.chapter && 
        (q.difficulty === weakArea.difficulty || q.difficulty === weakArea.difficulty - 1) &&
        !usedQuestionIds.has(q.questionId) // Ensure no duplicates by questionId
      );
      
      const questionsToAdd = relevantQuestions
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.ceil(count / Math.min(weakAreas.length, 3)));
      
      // Add questions and track their IDs
      for (const question of questionsToAdd) {
        if (adaptiveQuestions.length < count && !usedQuestionIds.has(question.questionId)) {
          adaptiveQuestions.push(question);
          usedQuestionIds.add(question.questionId);
        }
      }
    }

    // Fill remaining slots with random questions if needed
    if (adaptiveQuestions.length < count) {
      const remainingQuestions = existingQuestions
        .filter(q => !usedQuestionIds.has(q.questionId)) // Use questionId for deduplication
        .sort(() => Math.random() - 0.5)
        .slice(0, count - adaptiveQuestions.length);
      
      // Add remaining questions and track their IDs
      for (const question of remainingQuestions) {
        if (adaptiveQuestions.length < count && !usedQuestionIds.has(question.questionId)) {
          adaptiveQuestions.push(question);
          usedQuestionIds.add(question.questionId);
        }
      }
    }

    return adaptiveQuestions.slice(0, count);
  }

  async analyzePerformanceInsights(
    performanceData: {
      chapter: string;
      difficulty: number;
      accuracy: number;
      totalAttempts: number;
    }[]
  ): Promise<string[]> {
    if (!openai.apiKey) {
      return this.generateFallbackInsights(performanceData);
    }

    try {
      const performanceText = performanceData
        .map(p => `${p.chapter} Level ${p.difficulty}: ${p.accuracy.toFixed(1)}% (${p.totalAttempts} attempts)`)
        .join('\n');

      const response = await openai.chat.completions.create({
        model: "gpt-5",
        messages: [
          {
            role: "system",
            content: "You are an expert math tutor analyzing student performance. Provide specific, actionable insights and recommendations based on quiz performance data."
          },
          {
            role: "user",
            content: `Analyze this student's math quiz performance and provide 3-5 specific insights and recommendations:

${performanceText}

Respond with JSON in this format:
{
  "insights": [
    "specific insight or recommendation"
  ]
}`
          }
        ],
        response_format: { type: "json_object" },
        temperature: 0.7
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.insights || this.generateFallbackInsights(performanceData);

    } catch (error) {
      console.error('Error analyzing performance insights:', error);
      return this.generateFallbackInsights(performanceData);
    }
  }

  private generateFallbackInsights(
    performanceData: {
      chapter: string;
      difficulty: number;
      accuracy: number;
      totalAttempts: number;
    }[]
  ): string[] {
    const insights: string[] = [];
    
    const sortedByAccuracy = [...performanceData].sort((a, b) => a.accuracy - b.accuracy);
    const weakest = sortedByAccuracy[0];
    const strongest = sortedByAccuracy[sortedByAccuracy.length - 1];

    if (weakest && weakest.accuracy < 70) {
      insights.push(`Focus on ${weakest.chapter} Level ${weakest.difficulty} - your accuracy is ${weakest.accuracy.toFixed(1)}%, indicating this area needs more practice.`);
    }

    if (strongest && strongest.accuracy > 85) {
      insights.push(`Great work on ${strongest.chapter}! You've mastered this topic with ${strongest.accuracy.toFixed(1)}% accuracy.`);
    }

    const lowAttemptAreas = performanceData.filter(p => p.totalAttempts < 5);
    if (lowAttemptAreas.length > 0) {
      insights.push(`Consider practicing more questions in: ${lowAttemptAreas.map(p => p.chapter).join(', ')} to build stronger foundations.`);
    }

    const difficultAreas = performanceData.filter(p => p.difficulty >= 4 && p.accuracy < 60);
    if (difficultAreas.length > 0) {
      insights.push(`Advanced topics like ${difficultAreas.map(p => p.chapter).join(', ')} may benefit from reviewing fundamental concepts first.`);
    }

    return insights.length > 0 ? insights : [
      "Keep practicing regularly to maintain your math skills!",
      "Focus on understanding concepts rather than memorizing solutions.",
      "Try to identify patterns in the types of questions you find challenging."
    ];
  }
}

export const openAIService = new OpenAIService();
