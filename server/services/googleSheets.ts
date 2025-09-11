interface GoogleSheetsRow {
  Chapter: string;
  Question_ID: string;
  Question: string;
  Difficulty: string;
  'Choice 1': string;
  'Choice 2': string;
  'Choice 3': string;
  'Choice 4': string;
  'Correct Answer': string;
}

export class GoogleSheetsService {
  private readonly spreadsheetId = '1GlTWFoVkU6ashXGc4DNK0mTtuVr5MJ81_KFLgR0qOs8';
  private readonly apiKey: string;

  constructor() {
    this.apiKey = process.env.GOOGLE_SHEETS_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (!this.apiKey) {
      console.warn('Google Sheets API key not found. Using fallback data.');
    }
  }

  async fetchQuestions(): Promise<any[]> {
    if (!this.apiKey) {
      return this.getFallbackData();
    }

    try {
      const range = 'Sheet1!A2:I101'; // Skip header row, get all 100 questions
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/${range}?key=${this.apiKey}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Google Sheets API error: ${response.status}`);
      }

      const data = await response.json();
      const rows = data.values || [];

      return rows.map((row: string[], index: number) => ({
        questionId: index + 1,
        chapter: row[0] || '',
        question: row[2] || '',
        difficulty: parseInt(row[3]) || 1,
        choices: [
          row[4] || '',
          row[5] || '',
          row[6] || '',
          row[7] || ''
        ],
        correctAnswer: parseInt(row[8]) || 1
      })).filter((q: any) => q.chapter && q.question);

    } catch (error) {
      console.error('Error fetching from Google Sheets:', error);
      return this.getFallbackData();
    }
  }

  private getFallbackData() {
    // Based on the actual data from the Google Sheets
    return [
      {
        questionId: 1,
        chapter: "Ratio",
        question: "There are 12 apples and 8 oranges. Ratio apples : oranges?",
        difficulty: 1,
        choices: ["3:2", "2:3", "4:3", "5:4"],
        correctAnswer: 1
      },
      {
        questionId: 2,
        chapter: "Ratio",
        question: "Write ratio of 15 pencils to 10 erasers in simplest form.",
        difficulty: 1,
        choices: ["2:3", "3:2", "5:10", "10:15"],
        correctAnswer: 2
      },
      {
        questionId: 3,
        chapter: "Ratio",
        question: "A class has 18 boys, 12 girls. Ratio boys : total students?",
        difficulty: 1,
        choices: ["18:30", "3:5", "3:2", "5:3"],
        correctAnswer: 3
      },
      {
        questionId: 21,
        chapter: "Percentage",
        question: "What is 25% of 100?",
        difficulty: 1,
        choices: ["20", "25", "30", "40"],
        correctAnswer: 2
      },
      {
        questionId: 22,
        chapter: "Percentage",
        question: "Find 50% of 80.",
        difficulty: 1,
        choices: ["30", "35", "40", "50"],
        correctAnswer: 3
      },
      {
        questionId: 29,
        chapter: "Percentage",
        question: "A student scored 36 out of 50. What percent is this?",
        difficulty: 3,
        choices: ["60%", "70%", "72%", "75%"],
        correctAnswer: 3
      },
      {
        questionId: 41,
        chapter: "Negative Number",
        question: "What is –5 + 3?",
        difficulty: 1,
        choices: ["–8", "–2", "2", "8"],
        correctAnswer: 2
      },
      {
        questionId: 49,
        chapter: "Negative Number",
        question: "Multiply: (–3) × 4",
        difficulty: 3,
        choices: ["–12", "12", "–7", "7"],
        correctAnswer: 1
      },
      {
        questionId: 61,
        chapter: "Mean Median Mode",
        question: "Find the mean of 4, 6, 8.",
        difficulty: 1,
        choices: ["5", "6", "7", "8"],
        correctAnswer: 2
      },
      {
        questionId: 77,
        chapter: "Mean Median Mode",
        question: "The set is 5, 7, 9, 11, 13, 15. Find the median.",
        difficulty: 5,
        choices: ["9", "10", "11", "12"],
        correctAnswer: 2
      },
      {
        questionId: 81,
        chapter: "Decimal",
        question: "Add: 2.5 + 3.4",
        difficulty: 1,
        choices: ["5.8", "5.9", "6.0", "6.1"],
        correctAnswer: 2
      },
      {
        questionId: 98,
        chapter: "Decimal",
        question: "Multiply: 4.25 × 3.6",
        difficulty: 5,
        choices: ["15.1", "15.2", "15.3", "15.4"],
        correctAnswer: 2
      },
      // Add more questions to have sufficient data for testing
      {
        questionId: 4,
        chapter: "Ratio",
        question: "Bag has 24 red and 16 blue marbles. Ratio red : blue?",
        difficulty: 2,
        choices: ["2:3", "3:2", "4:3", "5:4"],
        correctAnswer: 2
      },
      {
        questionId: 25,
        chapter: "Percentage",
        question: "Find 20% of 150.",
        difficulty: 2,
        choices: ["20", "25", "30", "35"],
        correctAnswer: 3
      },
      {
        questionId: 45,
        chapter: "Negative Number",
        question: "What is 8 + (–3)?",
        difficulty: 2,
        choices: ["–5", "5", "11", "–11"],
        correctAnswer: 2
      },
      {
        questionId: 65,
        chapter: "Mean Median Mode",
        question: "Find the median of 1, 3, 5, 7, 9.",
        difficulty: 2,
        choices: ["3", "5", "7", "9"],
        correctAnswer: 2
      },
      {
        questionId: 85,
        chapter: "Decimal",
        question: "Add: 4.25 + 3.75",
        difficulty: 2,
        choices: ["7.9", "8.0", "8.1", "8.2"],
        correctAnswer: 2
      },
      {
        questionId: 7,
        chapter: "Ratio",
        question: "Recipe uses 4 sugar, 6 flour. Ratio sugar : flour simplified?",
        difficulty: 3,
        choices: ["4:6", "3:2", "2:3", "6:4"],
        correctAnswer: 3
      },
      {
        questionId: 30,
        chapter: "Percentage",
        question: "An item costs $500. If 12% tax is added, total price?",
        difficulty: 3,
        choices: ["$540", "$550", "$560", "$600"],
        correctAnswer: 1
      },
      {
        questionId: 50,
        chapter: "Negative Number",
        question: "Multiply: (–5) × (–2)",
        difficulty: 3,
        choices: ["–10", "10", "–7", "7"],
        correctAnswer: 2
      }
    ];
  }
}

export const googleSheetsService = new GoogleSheetsService();
