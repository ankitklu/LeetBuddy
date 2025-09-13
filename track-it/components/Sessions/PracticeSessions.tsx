import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, Play, Square, RotateCcw, Eye, ChevronRight, ChevronDown, Plus, X } from 'lucide-react';

interface Question {
  id: string;
  name: string;
  leetcodeUrl: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  completed?: boolean;
  timeSpent?: number;
  attempts?: number;
}

interface Session {
  id: string;
  name: string;
  questions: Question[];
  createdAt: string;
  totalTimeSpent?: number;
  completedQuestions?: number;
}

interface ActiveSession {
  session: Session;
  currentQuestionIndex: number;
  startTime: number;
  questionStartTime: number;
  isRunning: boolean;
  elapsedTime: number;
}

const PracticeSession: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showQuestionsList, setShowQuestionsList] = useState(false);
  
  // Create session form state
  const [sessionName, setSessionName] = useState('');
  const [questions, setQuestions] = useState<Question[]>([
    { id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }
  ]);
  
  // Stopwatch
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load sessions on component mount
  useEffect(() => {
    fetchSessions();
    
    // Listen for LeetCode verdict events
    const handleLeetCodeVerdict = (event: CustomEvent) => {
      const { verdict, attempts, accepted } = event.detail;
      
      if (activeSession && verdict === 'Accepted') {
        handleQuestionCompleted();
      }
      
      // Update attempts for current question
      if (activeSession) {
        updateQuestionAttempts(attempts);
      }
    };
    
    window.addEventListener('leetcode-verdict', handleLeetCodeVerdict as EventListener);
    
    return () => {
      window.removeEventListener('leetcode-verdict', handleLeetCodeVerdict as EventListener);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [activeSession]);

  // Stopwatch effect
  useEffect(() => {
    if (activeSession?.isRunning) {
      intervalRef.current = setInterval(() => {
        setActiveSession(prev => {
          if (!prev) return null;
          return {
            ...prev,
            elapsedTime: Date.now() - prev.startTime
          };
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [activeSession?.isRunning]);

  const fetchSessions = async () => {
    try {
      const response = await fetch('http://localhost:4000/api/sessions');
      const data = await response.json();
      setSessions(data);
    } catch (error) {
      console.error('Error fetching sessions:', error);
    }
  };

  const handleCreateSession = async () => {
    if (!sessionName || questions.some(q => !q.name || !q.leetcodeUrl)) {
      alert('Please fill all required fields');
      return;
    }

    try {
      const response = await fetch('http://localhost:4000/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sessionName,
          questions: questions.map(q => ({ ...q, id: Date.now().toString() + Math.random() }))
        })
    });
        console.log("body", response.body);

      if (response.ok) {
        console.log('Session created successfully');
        setShowCreateForm(false);
        setSessionName('');
        setQuestions([{ id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
        fetchSessions();
      }
      else{
        console.error('Failed to create session');
      }
    } catch (error) {
      console.error('Error creating session:', error);
    }
  };

  const startSession = (session: Session) => {
    const now = Date.now();
    setActiveSession({
      session,
      currentQuestionIndex: 0,
      startTime: now,
      questionStartTime: now,
      isRunning: true,
      elapsedTime: 0
    });
    
    // Navigate to first question
    if (session.questions[0]) {
      window.open(session.questions[0].leetcodeUrl, '_blank');
    }
  };

  const finishSession = async () => {
    if (!activeSession) return;
    
    try {
      await fetch(`/api/sessions/${activeSession.session.id}/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalTimeSpent: activeSession.elapsedTime,
          completedQuestions: activeSession.session.questions.filter(q => q.completed).length
        })
      });
      
      setActiveSession(null);
      fetchSessions();
    } catch (error) {
      console.error('Error finishing session:', error);
    }
  };

  const stopSession = () => {
    setActiveSession(prev => prev ? { ...prev, isRunning: false } : null);
  };

  const handleQuestionCompleted = async () => {
    if (!activeSession) return;

    const timeSpent = Date.now() - activeSession.questionStartTime;
    const currentQuestion = activeSession.session.questions[activeSession.currentQuestionIndex];
    
    try {
      await fetch(`http://localhost:4000/api/sessions/${activeSession.session.id}/questions/${currentQuestion.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeSpent })
      });
      
      // Update local state
      setActiveSession(prev => {
        if (!prev) return null;
        const updatedQuestions = [...prev.session.questions];
        updatedQuestions[prev.currentQuestionIndex] = {
          ...updatedQuestions[prev.currentQuestionIndex],
          completed: true,
          timeSpent
        };
        
        return {
          ...prev,
          session: { ...prev.session, questions: updatedQuestions }
        };
      });
    } catch (error) {
      console.error('Error updating question completion:', error);
    }
  };

  const updateQuestionAttempts = (attempts: number) => {
    setActiveSession(prev => {
      if (!prev) return null;
      const updatedQuestions = [...prev.session.questions];
      updatedQuestions[prev.currentQuestionIndex] = {
        ...updatedQuestions[prev.currentQuestionIndex],
        attempts
      };
      
      return {
        ...prev,
        session: { ...prev.session, questions: updatedQuestions }
      };
    });
  };

  const navigateQuestion = (direction: 'next' | 'prev') => {
    if (!activeSession) return;
    
    const newIndex = direction === 'next' 
      ? Math.min(activeSession.currentQuestionIndex + 1, activeSession.session.questions.length - 1)
      : Math.max(activeSession.currentQuestionIndex - 1, 0);
    
    const question = activeSession.session.questions[newIndex];
    if (question) {
      setActiveSession(prev => prev ? {
        ...prev,
        currentQuestionIndex: newIndex,
        questionStartTime: Date.now()
      } : null);
      
      window.open(question.leetcodeUrl, '_blank');
    }
  };

  const formatTime = (ms: number) => {
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const getProgressPercentage = () => {
    if (!activeSession) return 0;
    const completed = activeSession.session.questions.filter(q => q.completed).length;
    return (completed / activeSession.session.questions.length) * 100;
  };

  const addQuestion = () => {
    setQuestions([...questions, { id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
  };

  const removeQuestion = (index: number) => {
    if (questions.length > 1) {
      setQuestions(questions.filter((_, i) => i !== index));
    }
  };

  const updateQuestion = (index: number, field: keyof Question, value: string) => {
    const updated = [...questions];
    updated[index] = { ...updated[index], [field]: value };
    setQuestions(updated);
  };

  if (activeSession && activeSession.isRunning) {
    // Active Session View
    const currentQuestion = activeSession.session.questions[activeSession.currentQuestionIndex];
    
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg">
        {/* Header with stopwatch */}
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-4">
            <h3 className="text-lg font-semibold text-yellow-400">
              {activeSession.session.name}
            </h3>
            <div className="text-2xl font-mono text-green-400">
              {formatTime(activeSession.elapsedTime)}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={finishSession}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center gap-2"
            >
              <Square size={16} />
              Finish Session
            </button>
            <button
              onClick={stopSession}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg flex items-center gap-2"
            >
              <RotateCcw size={16} />
              Stop Session
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mb-6">
          <div className="flex justify-between text-sm text-gray-300 mb-2">
            <span>Progress</span>
            <span>{activeSession.session.questions.filter(q => q.completed).length}/{activeSession.session.questions.length}</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div 
              className="bg-yellow-400 h-2 rounded-full transition-all duration-300"
              style={{ width: `${getProgressPercentage()}%` }}
            ></div>
          </div>
        </div>

        {/* Current Question */}
        <div className="bg-gray-700 rounded-lg p-4 mb-4">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-lg font-medium text-white">{currentQuestion?.name}</h4>
            <span className={`px-2 py-1 rounded text-xs font-medium ${
              currentQuestion?.difficulty === 'Easy' ? 'bg-green-600' :
              currentQuestion?.difficulty === 'Medium' ? 'bg-yellow-600' : 'bg-red-600'
            }`}>
              {currentQuestion?.difficulty}
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-300">
            <span>Question {activeSession.currentQuestionIndex + 1} of {activeSession.session.questions.length}</span>
            {currentQuestion?.completed && (
              <span className="text-green-400 flex items-center gap-1">
                ✓ Completed
              </span>
            )}
            {currentQuestion?.attempts && (
              <span>Attempts: {currentQuestion.attempts}</span>
            )}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-between items-center">
          <button
            onClick={() => navigateQuestion('prev')}
            disabled={activeSession.currentQuestionIndex === 0}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-800 disabled:text-gray-500 text-white rounded-lg flex items-center gap-2"
          >
            <ChevronLeft size={16} />
            Previous
          </button>

          <button
            onClick={() => setShowQuestionsList(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2"
          >
            <Eye size={16} />
            View All Questions
          </button>

          <button
            onClick={() => navigateQuestion('next')}
            disabled={activeSession.currentQuestionIndex === activeSession.session.questions.length - 1}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-800 disabled:text-gray-500 text-white rounded-lg flex items-center gap-2"
          >
            Next
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Questions List Modal */}
        {showQuestionsList && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-lg p-6 w-96 max-h-96 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h4 className="text-lg font-semibold text-white">All Questions</h4>
                <button
                  onClick={() => setShowQuestionsList(false)}
                  className="text-gray-400 hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-2">
                {activeSession.session.questions.map((question, index) => (
                  <div
                    key={question.id}
                    className={`p-3 rounded-lg cursor-pointer ${
                      index === activeSession.currentQuestionIndex ? 'bg-yellow-600' : 'bg-gray-700 hover:bg-gray-600'
                    }`}
                    onClick={() => {
                      setActiveSession(prev => prev ? {
                        ...prev,
                        currentQuestionIndex: index,
                        questionStartTime: Date.now()
                      } : null);
                      window.open(question.leetcodeUrl, '_blank');
                      setShowQuestionsList(false);
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-white">{question.name}</span>
                      {question.completed && <span className="text-green-400">✓</span>}
                    </div>
                    <span className="text-xs text-gray-300">{question.difficulty}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeSession && !activeSession.isRunning) {
    // Stopped Session View
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-yellow-400">Session Paused</h3>
          <button
            onClick={() => setActiveSession(null)}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg flex items-center gap-2"
          >
            <ChevronLeft size={16} />
            Back to Sessions
          </button>
        </div>
        <p className="text-gray-300 mb-4">Session "{activeSession.session.name}" is currently paused.</p>
        <div className="flex gap-2">
          <button
            onClick={() => setActiveSession(prev => prev ? { ...prev, isRunning: true, startTime: Date.now() - prev.elapsedTime } : null)}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg"
          >
            Resume Session
          </button>
          <button
            onClick={finishSession}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg"
          >
            End Session
          </button>
        </div>
      </div>
    );
  }

  // Main Sessions View
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-semibold text-yellow-400">Practice Sessions</h3>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2"
        >
          <Plus size={16} />
          Create Session
        </button>
      </div>

      {/* Create Session Form */}
      {showCreateForm && (
        <div className="bg-gray-700 rounded-lg p-4 mb-6">
          <h4 className="text-lg font-medium text-white mb-4">Create New Session</h4>
          
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-300 mb-2">Session Name</label>
            <input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              className="w-full p-2 bg-gray-600 border border-gray-500 rounded text-white"
              placeholder="Enter session name"
            />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-300 mb-2">Questions</label>
            {questions.map((question, index) => (
              <div key={index} className="bg-gray-600 p-3 rounded mb-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-gray-300">Question {index + 1}</span>
                  {questions.length > 1 && (
                    <button
                      onClick={() => removeQuestion(index)}
                      className="text-red-400 hover:text-red-300"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={question.name}
                  onChange={(e) => updateQuestion(index, 'name', e.target.value)}
                  className="w-full p-2 bg-gray-500 border border-gray-400 rounded text-white mb-2"
                  placeholder="Question name"
                />
                <input
                  type="url"
                  value={question.leetcodeUrl}
                  onChange={(e) => updateQuestion(index, 'leetcodeUrl', e.target.value)}
                  className="w-full p-2 bg-gray-500 border border-gray-400 rounded text-white mb-2"
                  placeholder="LeetCode URL"
                />
                <select
                  value={question.difficulty}
                  onChange={(e) => updateQuestion(index, 'difficulty', e.target.value as 'Easy' | 'Medium' | 'Hard')}
                  className="p-2 bg-gray-500 border border-gray-400 rounded text-white"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
            ))}
            
            <button
              onClick={addQuestion}
              className="w-full p-2 border-2 border-dashed border-gray-500 rounded text-gray-400 hover:border-gray-400 hover:text-gray-300"
            >
              + Add Another Question
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCreateSession}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded"
            >
              Create Session
            </button>
            <button
              onClick={() => {
                setShowCreateForm(false);
                setSessionName('');
                setQuestions([{ id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
              }}
              className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Sessions List */}
      <div className="space-y-4">
        {sessions.length === 0 ? (
          <p className="text-gray-400 text-center py-8">No sessions created yet. Create your first session to get started!</p>
        ) : (
          sessions.map((session) => (
            <div key={session.id} className="bg-gray-700 rounded-lg p-4">
              <div className="flex justify-between items-center">
                <div>
                  <h4 className="text-lg font-medium text-white">{session.name}</h4>
                  <p className="text-sm text-gray-300">
                    {session.questions.length} questions • Created {new Date(session.createdAt).toLocaleDateString()}
                  </p>
                  {session.completedQuestions !== undefined && (
                    <p className="text-sm text-gray-300">
                      Completed: {session.completedQuestions}/{session.questions.length}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => startSession(session)}
                  className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg flex items-center gap-2"
                >
                  <Play size={16} />
                  Start Session
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default PracticeSession;