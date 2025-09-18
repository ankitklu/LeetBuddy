import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, Play, Square, RotateCcw, Eye, ChevronRight, ChevronDown, Plus, X } from 'lucide-react';

interface Question {
  _id?: string;
  name: string;
  leetcodeUrl: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  completed?: boolean;
  timeSpent?: number;
  attempts?: number;
}

interface Session {
  _id: string;
  name: string;
  username: string;
  questions: Question[];
  createdAt: string;
  totalTimeSpent?: number;
  completedQuestions?: number;
  isActive?: boolean;
  startedAt?: string;
  finishedAt?: string;
}

interface ActiveSession {
  session: Session;
  currentQuestionIndex: number;
  startTime: number;
  questionStartTime: number;
  isRunning: boolean;
  elapsedTime: number;
}

interface LeetCodeUser {
  username: string
  avatar: string
  ranking: number
}

// Your existing function, slightly refactored
const fetchLeetCodeUser = async (): Promise<LeetCodeUser | null> => {
  try {
    // 1️⃣ Fetch current user info from LeetCode
    const meResp = await fetch("https://leetcode.com/api/problems/algorithms/", {
      credentials: "include"
    })
    if (!meResp.ok) return null

    const meJson = await meResp.json()
    const username = meJson?.user_name || meJson?.userName || meJson?.username
    if (!username) return null

    // Fetch profile details using GraphQL
    const resp = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        query: `
          query getUser($username: String!) {
            matchedUser(username: $username) {
              username
              profile { userAvatar ranking }
            }
          }
        `,
        variables: { username }
      })
    })
    if (!resp.ok) return null

    const json = await resp.json()
    const user = json?.data?.matchedUser
    if (!user) return null

    // Format the user object
    const formatted: LeetCodeUser = {
      username: user.username,
      avatar: user.profile?.userAvatar ?? "",
      ranking: user.profile?.ranking ?? 0
    }

    return formatted
  } catch (err) {
    console.error("Error fetching LeetCode user:", err)
    return null
  }
}

//Now, your `getCurrentUser` simply calls `fetchLeetCodeUser`
const getCurrentUser = async (): Promise<LeetCodeUser | null> => {
  return await fetchLeetCodeUser()
}


const PracticeSession: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showQuestionsList, setShowQuestionsList] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ username: string } | null>(null);
  
  // Create session form state
  const [sessionName, setSessionName] = useState('');
  const [questions, setQuestions] = useState<Question[]>([
    { _id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }
  ]);

  const [title, setTitle] = useState<string>("");
  const [verdict, setVerdict] = useState<string>("");
  const [attempts, setAttempts] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'info' | 'ai'>('info');
  const [aiContext, setAiContext] = useState<{ description: string; code: string }>({ description: '', code: '' });
  const [aiAnswer, setAiAnswer] = useState<string>("");

  const [buttonClicked, setButtonClicked] = useState<string | null>("");

  
  // Stopwatch
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [prev, setPrev] = useState<string>("");

// Add this state
const [isSolved, setIsSolved] = useState(false);

useEffect(() => {
  const listener = (msg: any) => {
    console.log("📥 Sidepanel got:", msg)
    console.log("msg type from backround is: ", msg.type)

    if (msg.type === "QUESTION_INFO") {
      if (msg.title !== prev) {
        setVerdict("—")
        setButtonClicked("—")
        setPrev(msg.title)
      }
      setTitle(msg.title)
    }
    if (msg.type === "VERDICT") {
      if (msg.source === "submit") {
        setButtonClicked("Submit")
      }
      setVerdict(msg.verdict)
      if (msg.attempts) setAttempts(msg.attempts)
    }
    if (msg.type === "OPEN_AI_TAB") {
      setActiveTab("ai")
      setAiContext({
        description: msg.description || "",
        code: msg.code || ""
      })

      // ✨ Call backend to fetch AI response
      fetch("http://localhost:4000/api/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: msg.description,
          code: msg.code
        })
      })
        .then((res) => res.json())
        .then((data) => {
          setAiAnswer(data.answer || "No response from AI")
        })
        .catch((err) => {
          console.error("AI fetch error:", err)
          setAiAnswer("Failed to fetch AI response")
        })
    }
  }

  chrome.runtime.onMessage.addListener(listener)
  return () => chrome.runtime.onMessage.removeListener(listener)
}, [prev])

  // Load sessions on component mount
  useEffect(() => {
    const loadUserAndSessions = async () => {
      const user = await getCurrentUser();
      setCurrentUser(user);
      if (user) {
        fetchSessions(user.username);
      }
    };
    loadUserAndSessions();

    // Listen for LeetCode verdict events
    const handleLeetCodeVerdict = (event: CustomEvent) => {
      const { verdict, attempts, accepted } = event.detail;

      if (activeSession && verdict === 'Accepted') {
        handleQuestionCompleted();
      }

      // Update attempts for current question
      if (activeSession && attempts > 0) {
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

  // Stopwatch effect (fix: always run interval, only update if running)
  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setActiveSession(prev => {
        if (!prev || !prev.isRunning) return prev;
        return {
          ...prev,
          elapsedTime: Date.now() - prev.startTime
        };
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []); // run only once on mount

  const fetchSessions = async (username: string) => {
    try {
      const response = await fetch(`http://localhost:4000/api/sessions/user/${username}`);
      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (error) {
      console.error('Error fetching sessions:', error);
    }
  };

  const handleCreateSession = async () => {
    if (!sessionName || questions.some(q => !q.name || !q.leetcodeUrl) || !currentUser) {
      alert('Please fill all required fields');
      return;
    }

    try {
      const response = await fetch('http://localhost:4000/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sessionName,
          username: currentUser.username,
          questions: questions.filter(q => q.name && q.leetcodeUrl),
        })
        
      });
      console.log("Response :: ", response.body);

      if (response.ok) {
        console.log('Session created successfully');
        setShowCreateForm(false);
        setSessionName('');
        setQuestions([{ _id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
        fetchSessions(currentUser.username);
      } else {
        console.error('Failed to create session');
      }
    } catch (error) {
      console.error('Error creating session:', error);
    }
  };

  const startSession = async (session: Session) => {
    try {
      // Mark session as started in backend
      await fetch(`http://localhost:4000/api/sessions/${session._id}/start`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' }
      });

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
    } catch (error) {
      console.error('Error starting session:', error);
    }
  };

  const finishSession = async () => {
    if (!activeSession) return;
    
    try {
      await fetch(`http://localhost:4000/api/sessions/${activeSession.session._id}/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalTimeSpent: activeSession.elapsedTime
        })
      });
      
      setActiveSession(null);
      if (currentUser) {
        fetchSessions(currentUser.username);
      }
    } catch (error) {
      console.error('Error finishing session:', error);
    }
  };

  const stopSession = () => {
    setActiveSession(prev => prev ? { ...prev, isRunning: false } : null);
  };

  const resumeSession = () => {
    setActiveSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        isRunning: true,
        startTime: Date.now() - prev.elapsedTime
      };
    });
  };

  const handleQuestionCompleted = async () => {
    if (!activeSession) return;

    const timeSpent = Date.now() - activeSession.questionStartTime;
    const currentQuestion = activeSession.session.questions[activeSession.currentQuestionIndex];
    
    try {
      const response = await fetch(`http://localhost:4000/api/sessions/${activeSession.session._id}/questions/${currentQuestion._id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeSpent, attempts: currentQuestion.attempts || 1 })
      });
      
      if (response.ok) {
        const updatedSession = await response.json();
        // Update local state
        setActiveSession(prev => {
          if (!prev) return null;
          return {
            ...prev,
            session: updatedSession
          };
        });
      }
    } catch (error) {
      console.error('Error updating question completion:', error);
    }
  };

  const updateQuestionAttempts = async (attempts: number) => {
    if (!activeSession) return;

    const currentQuestion = activeSession.session.questions[activeSession.currentQuestionIndex];
    
    try {
      await fetch(`http://localhost:4000/api/sessions/${activeSession.session._id}/questions/${currentQuestion._id}/attempts`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempts })
      });

      // Update local state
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
    } catch (error) {
      console.error('Error updating question attempts:', error);
    }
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
    setQuestions([...questions, { _id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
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
      <div className="bg-slate-800 text-white h-full max-w-[380px] mx-auto p-2">
        {/* Header with stopwatch */}
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold text-yellow-400">
              {activeSession.session.name}
            </h3>
            <div className="text-xl font-mono text-green-400 bg-slate-700 px-2 py-1 rounded-lg">
              {formatTime(activeSession.elapsedTime)}
            </div>
          </div>
          <div className="flex gap-1">
            <button
              onClick={finishSession}
              className="px-2 py-1 bg-green-600 hover:bg-green-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
            >
              <Square size={14} />
              Finish
            </button>
            <button
              onClick={stopSession}
              className="px-2 py-1 bg-red-600 hover:bg-red-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
            >
              <RotateCcw size={14} />
              Stop
            </button>
          </div>
        </div>

        {/* Progress section */}
        <div className="mb-4 bg-slate-700 rounded-lg p-2">
          <div className="flex justify-between items-center mb-1">
            <span className="text-base font-medium">Progress</span>
            <span className="text-blue-400 font-mono text-base">
              {activeSession.session.questions.filter(q => q.completed).length}/{activeSession.session.questions.length}
            </span>
          </div>
          <div className="w-full bg-slate-600 rounded-full h-2">
            <div 
              className="bg-blue-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${getProgressPercentage()}%` }}
            ></div>
          </div>
          <div className="mt-1 text-center">
            <span className="text-slate-400 text-xs">Problem {activeSession.currentQuestionIndex + 1} of {activeSession.session.questions.length}</span>
          </div>
        </div>

        {/* Current Problem section */}
        <div className="mb-4 bg-slate-700 rounded-lg p-3">
          <h2 className="text-lg font-bold mb-2">Current Problem</h2>
          
          <div className="bg-slate-600 rounded-lg p-2">
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-base font-medium text-white flex-1">{currentQuestion?.name}</h3>
              <span className={`px-2 py-0.5 rounded-lg text-xs font-medium ml-2 ${
                currentQuestion?.difficulty === 'Easy' ? 'bg-green-600' :
                currentQuestion?.difficulty === 'Medium' ? 'bg-yellow-600' : 'bg-red-600'
              }`}>
                {currentQuestion?.difficulty}
              </span>
            </div>
            
            <div className="flex items-center gap-3 text-xs">
              {(buttonClicked === "Submit" && verdict === "Accepted") && (
                <div className="flex items-center gap-1 text-green-400">
                  <span>✓ Solved</span>
                </div>
              )}
              {currentQuestion?.attempts && (
                <div className="flex items-center gap-1">
                  <span className="text-orange-400">🎯 {currentQuestion.attempts} attempts</span>
                </div>
              )}
              
            </div>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-between items-center">
          <button
            onClick={() => navigateQuestion('prev')}
            disabled={activeSession.currentQuestionIndex === 0}
            className="px-3 py-2 bg-slate-600 hover:bg-slate-700 disabled:bg-slate-800 disabled:text-gray-500 text-xs rounded-lg flex items-center gap-1 transition-colors"
          >
            <ChevronLeft size={14} />
            Previous
          </button>

          <button
            onClick={() => setShowQuestionsList(true)}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
          >
            <Eye size={14} />
            View All
          </button>

          <button
            onClick={() => navigateQuestion('next')}
            disabled={activeSession.currentQuestionIndex === activeSession.session.questions.length - 1}
            className="px-3 py-2 bg-slate-600 hover:bg-slate-700 disabled:bg-slate-800 disabled:text-gray-500 text-xs rounded-lg flex items-center gap-1 transition-colors"
          >
            Next
            <ChevronRight size={14} />
          </button>
        </div>

        {/* Questions List Modal */}
        {showQuestionsList && (
          <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
            <div className="bg-slate-800 rounded-lg p-3 w-full max-w-[320px] max-h-72 overflow-y-auto border border-slate-600">
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-base font-semibold text-white">All Questions</h4>
                <button
                  onClick={() => setShowQuestionsList(false)}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-1">
                {activeSession.session.questions.map((question, index) => (
                  <div
                    key={question._id}
                    className={`p-2 rounded-lg cursor-pointer transition-colors ${
                      index === activeSession.currentQuestionIndex 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-slate-700 hover:bg-slate-600'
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
                      <span className="text-white font-medium text-sm">{question.name}</span>
                      {question.completed && <span className="text-green-400">✓</span>}
                    </div>
                    <div className="flex justify-between items-center mt-0.5">
                      <span className="text-xs text-gray-300">{question.difficulty}</span>
                      {question.attempts && (
                        <span className="text-xs text-orange-400">{question.attempts} attempts</span>
                      )}
                      {currentQuestion?.completed && (
                        <span className="text-green-500 font-bold">Accepted</span>
                      )}
                    </div>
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
      <div className="bg-slate-800 text-white h-full max-w-[380px] mx-auto p-2">
        <div className="w-full">
          <div className="bg-slate-700 rounded-lg p-3">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-semibold text-yellow-400">Session Paused</h3>
              <button
                onClick={() => setActiveSession(null)}
                className="px-2 py-1 bg-slate-600 hover:bg-slate-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
              >
                <ChevronLeft size={14} />
                Back
              </button>
            </div>
            <p className="text-gray-300 mb-3 text-sm">Session "{activeSession.session.name}" is currently paused.</p>
            <div className="text-xl font-mono text-blue-400 mb-3">
              Time Elapsed: {formatTime(activeSession.elapsedTime)}
            </div>
            <div className="flex gap-2">
              <button
                onClick={resumeSession}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
              >
                <Play size={14} />
                Resume
              </button>
              <button
                onClick={finishSession}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
              >
                <Square size={14} />
                End
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main Sessions View
  return (
    <div className="bg-slate-800 text-white h-full max-w-[380px] mx-auto p-2">
      <div className="w-full">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold text-yellow-400">DSA Practice Sheet</h1>
          <button className="text-blue-400 hover:text-blue-300 text-xs transition-colors">View all</button>
        </div>

        <div className="bg-slate-700 rounded-lg p-3 mb-4">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-lg font-semibold text-white">Practice Sessions</h2>
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
            >
              <Plus size={14} />
              Create
            </button>
          </div>

          {/* Create Session Form */}
          {showCreateForm && (
            <div className="bg-slate-600 rounded-lg p-3 mb-3 border border-slate-500">
              <h3 className="text-base font-semibold text-white mb-2">Create New Session</h3>
              
              <div className="mb-2">
                <label className="block text-xs font-medium text-gray-300 mb-1">Session Name</label>
                <input
                  type="text"
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                  className="w-full p-2 bg-slate-500 border border-slate-400 rounded-lg text-xs text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter session name"
                />
              </div>

              <div className="mb-3">
                <label className="block text-xs font-medium text-gray-300 mb-1">Questions</label>
                {questions.map((question, index) => (
                  <div key={index} className="bg-slate-500 p-2 rounded-lg mb-2 border border-slate-400">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-medium text-gray-300">Question {index + 1}</span>
                      {questions.length > 1 && (
                        <button
                          onClick={() => removeQuestion(index)}
                          className="text-red-400 hover:text-red-300 transition-colors"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={question.name}
                      onChange={(e) => updateQuestion(index, 'name', e.target.value)}
                      className="w-full p-1 bg-slate-400 border border-slate-300 rounded-lg text-xs text-white placeholder-gray-400 mb-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Question name"
                    />
                    <input
                      type="url"
                      value={question.leetcodeUrl}
                      onChange={(e) => updateQuestion(index, 'leetcodeUrl', e.target.value)}
                      className="w-full p-1 bg-slate-400 border border-slate-300 rounded-lg text-xs text-white placeholder-gray-400 mb-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="LeetCode URL"
                    />
                    <select
                      value={question.difficulty}
                      onChange={(e) => updateQuestion(index, 'difficulty', e.target.value as 'Easy' | 'Medium' | 'Hard')}
                      className="p-1 bg-slate-400 border border-slate-300 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                ))}
                
                <button
                  onClick={addQuestion}
                  className="w-full p-2 border-2 border-dashed border-slate-400 rounded-lg text-xs text-slate-400 hover:border-slate-300 hover:text-slate-300 transition-colors"
                >
                  + Add Another Question
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleCreateSession}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-xs rounded-lg transition-colors"
                >
                  Create
                </button>
                <button
                  onClick={() => {
                    setShowCreateForm(false);
                    setSessionName('');
                    setQuestions([{ _id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
                  }}
                  className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-xs rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Sessions List */}
          <div className="space-y-2">
            {sessions.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-gray-400 text-base">No sessions created yet.</p>
                <p className="text-gray-500 text-xs">Create your first session to get started!</p>
              </div>
            ) : (
              sessions.map((session) => (
                <div key={session._id} className="bg-slate-600 rounded-lg p-2 border border-slate-500">
                  <div className="flex justify-between items-center">
                    <div className="flex-1">
                      <h3 className="text-base font-semibold text-white mb-1">{session.name}</h3>
                      <div className="flex items-center gap-2 text-xs text-gray-300">
                        <span>{session.questions.length} questions</span>
                        {session.completedQuestions !== undefined && (
                          <>
                            Completed: {session.completedQuestions}/{session.questions.length}
                          </>
                        )}
                      </div>
                      {session.totalTimeSpent && (
                        <div className="text-xs text-blue-400 mt-0.5">
                          Total time: {formatTime(session.totalTimeSpent)}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => startSession(session)}
                      className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-xs rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <Play size={14} />
                      Start
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PracticeSession;