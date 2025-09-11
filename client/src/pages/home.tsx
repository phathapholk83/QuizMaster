import { useState } from "react";
import { QuizSection } from "@/components/QuizSection";
import { AnalyticsSection } from "@/components/AnalyticsSection";
import { ProgressSection } from "@/components/ProgressSection";

export default function Home() {
  const [currentSection, setCurrentSection] = useState<'quiz' | 'analytics' | 'progress'>('quiz');
  const [currentScore, setCurrentScore] = useState(0);
  const [adaptiveQuizAreas, setAdaptiveQuizAreas] = useState<{ chapter: string; difficulty: number; accuracy: number }[]>([]);

  const handleStartAdaptiveQuiz = (weakAreas: { chapter: string; difficulty: number; accuracy: number }[]) => {
    setAdaptiveQuizAreas(weakAreas);
    setCurrentSection('quiz');
  };

  const NavButton = ({ 
    section, 
    children, 
    isActive 
  }: { 
    section: 'quiz' | 'analytics' | 'progress';
    children: React.ReactNode;
    isActive: boolean;
  }) => (
    <button
      onClick={() => setCurrentSection(section)}
      className={`transition-colors ${
        isActive
          ? 'text-primary font-medium border-b-2 border-primary pb-1'
          : 'text-muted-foreground hover:text-foreground'
      }`}
      data-testid={`nav-${section}`}
    >
      {children}
    </button>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation Header */}
      <header className="bg-card shadow-sm border-b border-border sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                  <span className="text-primary-foreground font-bold text-sm">AQ</span>
                </div>
                <h1 className="text-xl font-bold text-foreground">Adaptive Quiz</h1>
              </div>
            </div>
            <nav className="hidden md:flex space-x-8">
              <NavButton section="quiz" isActive={currentSection === 'quiz'}>
                Quiz
              </NavButton>
              <NavButton section="analytics" isActive={currentSection === 'analytics'}>
                Analytics
              </NavButton>
              <NavButton section="progress" isActive={currentSection === 'progress'}>
                Progress
              </NavButton>
            </nav>
            <div className="flex items-center space-x-3">
              <div className="text-sm text-muted-foreground">
                Score: <span className="font-semibold text-foreground" data-testid="current-score">{currentScore}</span>/10
              </div>
              <div className="w-8 h-8 bg-muted rounded-full flex items-center justify-center">
                <span className="text-muted-foreground text-xs">👤</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {currentSection === 'quiz' && <QuizSection onScoreUpdate={setCurrentScore} adaptiveQuizAreas={adaptiveQuizAreas} />}
        {currentSection === 'analytics' && <AnalyticsSection onStartAdaptiveQuiz={handleStartAdaptiveQuiz} onNavigateToSection={setCurrentSection} />}
        {currentSection === 'progress' && <ProgressSection />}
      </div>
    </div>
  );
}
