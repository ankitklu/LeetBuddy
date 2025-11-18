import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, Play, Square, RotateCcw, Eye, ChevronRight, ChevronDown, Plus, X, Trophy, Timer, Target, CheckCircle, Clock, BookOpen, Zap } from 'lucide-react';
import Stopwatch from '~components/Stopwatch';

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
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionPage, setSessionPage] = useState(1);
  const [sessionTotalPages, setSessionTotalPages] = useState(1);
  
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
  const [isSolved, setIsSolved] = useState(false);

  useEffect(() => {
    const listener = (msg: any) => {
      console.log("🔥 Sidepanel got:", msg)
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
        fetchSessions(user.username, 1);
      } else {
        setSessionsLoading(false);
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

  useEffect(() => {
    if (verdict === "Accepted" && buttonClicked === "Submit" && activeSession) {
      handleQuestionCompleted()
    }
  }, [verdict, buttonClicked])


  const fetchSessions = async (username: string, page = 1) => {
    setSessionsLoading(true);
    try {
      const response = await fetch(`http://localhost:4000/api/sessions/user/${username}?page=${page}&limit=5`);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          setSessions(data);
          setSessionPage(1);
          setSessionTotalPages(1);
        } else {
          setSessions(data.sessions || []);
          setSessionPage(data.pagination?.page || 1);
          setSessionTotalPages(data.pagination?.totalPages || 1);
        }
      }
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setSessionsLoading(false);
    }
  };

  const goToPage = (page: number) => {
    if (!currentUser || page < 1 || page > sessionTotalPages) return;
    fetchSessions(currentUser.username, page);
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
        fetchSessions(currentUser.username, 1);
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
      const response = await fetch(`http://localhost:4000/api/sessions/${activeSession.session._id}/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalTimeSpent: activeSession.elapsedTime
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Failed to finish session' }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }
      
      setActiveSession(null);
      if (currentUser) {
        fetchSessions(currentUser.username, sessionPage);
      }
    } catch (error) {
      console.error('Error finishing session:', error);
      alert(`Failed to finish session: ${error.message || 'Unknown error'}`);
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
    // Active Session View (Smaller)
    const currentQuestion = activeSession.session.questions[activeSession.currentQuestionIndex];
    
    return (
      <div className="h-full bg-gradient-to-br from-gray-950 via-gray-900 to-black text-white relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-10 -right-10 w-24 h-24 bg-green-400/10 rounded-full blur-2xl animate-float"></div>
          <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl animate-float-delayed"></div>
        </div>

        <div className="relative z-10 p-1 h-full overflow-y-auto custom-scrollbar">
          {/* Header with enhanced stopwatch - Smaller */}
          <div className="mb-3 animate-slide-down">
            <div className="bg-gray-800/40 backdrop-blur-md rounded-xl border border-gray-700/50 p-3 shadow-2xl">
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2">
                  <div className="p-1 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-md">
                    <Trophy className="text-yellow-400" size={14} />
                  </div>
                  <h3 className="text-sm font-bold text-white">{activeSession.session.name}</h3>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={finishSession}
                    className="px-2 py-1 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white text-xs rounded-md flex items-center gap-1 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-green-500/25"
                  >
                    <CheckCircle size={10} />
                    Finish
                  </button>
                  <button
                    onClick={stopSession}
                    className="px-2 py-1 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white text-xs rounded-md flex items-center gap-1 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-red-500/25"
                  >
                    <Square size={10} />
                    Pause
                  </button>
                </div>
              </div>
              
              <div className="bg-gray-700/50 backdrop-blur-sm rounded-lg p-2 border border-gray-600/50">
                <div className="flex items-center justify-center gap-2">
                  <Clock className="text-blue-400 animate-pulse" size={14} />
                  <div className="text-lg font-mono text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 font-bold">
                    <Stopwatch
                      verdict={verdict}
                      buttonClicked={buttonClicked ?? ""}
                      question={title}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Enhanced Progress section - Smaller */}
          <div className="mb-3 animate-fade-in">
            <div className="bg-gray-800/40 backdrop-blur-md rounded-xl border border-gray-700/50 p-3 shadow-xl hover:shadow-blue-500/10 transition-all duration-500">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1 bg-gradient-to-br from-blue-400/20 to-purple-500/20 rounded-md">
                  <Target className="text-blue-400" size={12} />
                </div>
                <span className="text-sm font-semibold text-white">Progress</span>
                <div className="ml-auto">
                  <span className="text-blue-400 font-bold text-sm">
                    {activeSession.session.questions.filter(q => q.completed).length}/{activeSession.session.questions.length}
                  </span>
                </div>
              </div>
              
              <div className="relative">
                <div className="w-full bg-gray-700/50 rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-blue-500 via-purple-500 to-blue-600 h-1.5 rounded-full transition-all duration-700 ease-out relative overflow-hidden"
                    style={{ width: `${getProgressPercentage()}%` }}
                  >
                    <div className="absolute inset-0 bg-white/20 animate-shimmer"></div>
                  </div>
                </div>
                <div className="mt-1 text-center">
                  <span className="text-gray-400 text-xs">
                    Problem {activeSession.currentQuestionIndex + 1} of {activeSession.session.questions.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Enhanced Current Problem section - Smaller */}
          <div className="mb-3 animate-slide-up">
            <div className="bg-gray-800/40 backdrop-blur-md rounded-xl border border-gray-700/50 p-3 shadow-xl hover:shadow-purple-500/10 transition-all duration-500">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1 bg-gradient-to-br from-purple-400/20 to-pink-500/20 rounded-md">
                  <BookOpen className="text-purple-400" size={12} />
                </div>
                <h2 className="text-sm font-bold text-white">Current Problem</h2>
              </div>
              
              <div className="bg-gray-700/50 backdrop-blur-sm rounded-lg p-2.5 border border-gray-600/50 hover:border-purple-400/50 transition-all duration-300">
                <div className="flex justify-between items-start mb-1">
                  <h3 className="text-xs font-semibold text-white flex-1 leading-tight">
                    {currentQuestion?.name}
                  </h3>
                  <span className={`px-1.5 py-0.5 rounded-full text-xs font-bold ml-2 shadow-lg ${
                    currentQuestion?.difficulty === 'Easy' ? 'bg-gradient-to-r from-green-500 to-green-600 text-white' :
                    currentQuestion?.difficulty === 'Medium' ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white' : 
                    'bg-gradient-to-r from-red-500 to-red-600 text-white'
                  }`}>
                    {currentQuestion?.difficulty}
                  </span>
                </div>
                
                <div className="flex items-center gap-2 text-xs">
                  {(buttonClicked === "Submit" && verdict === "Accepted") && (
                    <div className="flex items-center gap-1 text-green-400 animate-bounce-slow">
                      <CheckCircle size={10} />
                      <span className="font-medium">Solved!</span>
                    </div>
                  )}
                  {currentQuestion?.attempts && (
                    <div className="flex items-center gap-1 text-orange-400">
                      <Zap size={10} />
                      <span>{currentQuestion.attempts} attempts</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Enhanced Navigation - Smaller */}
          <div className="flex justify-between items-center gap-1.5 animate-fade-in">
            <button
              onClick={() => navigateQuestion('prev')}
              disabled={activeSession.currentQuestionIndex === 0}
              className="flex-1 px-2 py-1.5 bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-500 hover:to-gray-600 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 text-white text-xs rounded-lg flex items-center justify-center gap-1 transition-all duration-300 transform hover:scale-105 disabled:hover:scale-100 shadow-lg"
            >
              <ChevronLeft size={12} />
              Previous
            </button>

            <button
              onClick={() => setShowQuestionsList(true)}
              className="flex-1 px-2 py-1.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white text-xs rounded-lg flex items-center justify-center gap-1 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-blue-500/25"
            >
              <Eye size={12} />
              View All
            </button>

            <button
              onClick={() => navigateQuestion('next')}
              disabled={activeSession.currentQuestionIndex === activeSession.session.questions.length - 1}
              className="flex-1 px-2 py-1.5 bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-500 hover:to-gray-600 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 text-white text-xs rounded-lg flex items-center justify-center gap-1 transition-all duration-300 transform hover:scale-105 disabled:hover:scale-100 shadow-lg"
            >
              Next
              <ChevronRight size={12} />
            </button>
          </div>

          {/* Enhanced Questions List Modal - Smaller */}
          {showQuestionsList && (
            <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 animate-fade-in">
              <div className="bg-gray-800/90 backdrop-blur-md rounded-xl p-3 w-full max-w-[280px] max-h-[300px] border border-gray-600/50 shadow-2xl animate-scale-in">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-bold text-white flex items-center gap-1">
                    <BookOpen className="text-blue-400" size={14} />
                    All Questions
                  </h4>
                  <button
                    onClick={() => setShowQuestionsList(false)}
                    className="text-gray-400 hover:text-white transition-colors p-0.5 hover:bg-gray-700/50 rounded-md"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="space-y-1 overflow-y-auto max-h-[220px] custom-scrollbar">
                  {activeSession.session.questions.map((question, index) => (
                    <div
                      key={question._id}
                      className={`p-2 rounded-lg cursor-pointer transition-all duration-300 border ${
                        index === activeSession.currentQuestionIndex 
                          ? 'bg-gradient-to-r from-blue-600/50 to-purple-600/50 border-blue-400/50 text-white shadow-lg' 
                          : 'bg-gray-700/50 hover:bg-gray-600/50 border-gray-600/30 hover:border-gray-500/50'
                      } hover:scale-[1.02]`}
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
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-white font-medium text-xs leading-tight flex-1 mr-1">
                          {question.name}
                        </span>
                        {question.completed && (
                          <CheckCircle className="text-green-400 flex-shrink-0" size={10} />
                        )}
                      </div>
                      <div className="flex justify-between items-center">
                        <span className={`text-xs px-1 py-0.5 rounded-full font-medium ${
                          question.difficulty === 'Easy' ? 'bg-green-500/20 text-green-400' :
                          question.difficulty === 'Medium' ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-red-500/20 text-red-400'
                        }`}>
                          {question.difficulty}
                        </span>
                        {question.attempts && (
                          <span className="text-xs text-orange-400 bg-orange-500/20 px-1 py-0.5 rounded-full">
                            {question.attempts} attempts
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <style>{`
          @keyframes float {
            0%, 100% { transform: translateY(0px) rotate(0deg); }
            50% { transform: translateY(-10px) rotate(180deg); }
          }
          @keyframes float-delayed {
            0%, 100% { transform: translateY(0px) rotate(0deg); }
            50% { transform: translateY(10px) rotate(-180deg); }
          }
          @keyframes shimmer {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
          @keyframes scale-in {
            0% { transform: scale(0.8); opacity: 0; }
            100% { transform: scale(1); opacity: 1; }
          }
          @keyframes fade-in {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes slide-down {
            from { opacity: 0; transform: translateY(-20px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes slide-up {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes bounce-slow {
            0%, 20%, 53%, 80%, 100% { transform: translateY(0); }
            40%, 43% { transform: translateY(-8px); }
            70% { transform: translateY(-4px); }
            90% { transform: translateY(-2px); }
          }
          .animate-float { animation: float 4s ease-in-out infinite; }
          .animate-float-delayed { animation: float-delayed 6s ease-in-out infinite; }
          .animate-shimmer { animation: shimmer 2s infinite; }
          .animate-scale-in { animation: scale-in 0.3s ease-out; }
          .animate-fade-in { animation: fade-in 0.6s ease-out; }
          .animate-slide-down { animation: slide-down 0.6s ease-out; }
          .animate-slide-up { animation: slide-up 0.6s ease-out; }
          .animate-bounce-slow { animation: bounce-slow 2s infinite; }
          .custom-scrollbar::-webkit-scrollbar { width: 4px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: rgba(55, 65, 81, 0.1); border-radius: 10px; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: linear-gradient(to bottom, #3b82f6, #8b5cf6); border-radius: 10px; }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: linear-gradient(to bottom, #2563eb, #7c3aed); }
        `}</style>
      </div> 
    );
  }

  if (activeSession && !activeSession.isRunning) {
    // Enhanced Stopped Session View - Smaller
    return (
      <div className="h-full bg-gradient-to-br from-gray-950 via-gray-900 to-black text-white relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 right-1/4 w-20 h-20 bg-orange-400/10 rounded-full blur-2xl animate-pulse-slow"></div>
          <div className="absolute bottom-1/4 left-1/4 w-20 h-20 bg-blue-500/10 rounded-full blur-2xl animate-pulse-slow" style={{ animationDelay: '1s' }}></div>
        </div>

        <div className="relative z-10 p-3 h-full flex items-center justify-center">
          <div className="w-full max-w-xs animate-scale-in">
            <div className="bg-gray-800/40 backdrop-blur-md rounded-xl border border-gray-700/50 p-4 shadow-2xl">
              <div className="text-center mb-4">
                <div className="w-12 h-12 mx-auto mb-3 bg-gradient-to-br from-orange-400/20 to-red-500/20 rounded-full flex items-center justify-center">
                  <Square className="text-orange-400" size={20} />
                </div>
                <h3 className="text-lg font-bold text-white mb-1">Session Paused</h3>
                <p className="text-gray-300 text-xs">
                  "{activeSession.session.name}" is currently paused
                </p>
              </div>

              <div className="bg-gray-700/50 backdrop-blur-sm rounded-lg p-3 mb-4 border border-gray-600/50">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">
                    <Timer className="text-blue-400" size={14} />
                    <span className="text-gray-300 font-medium text-sm">Time Elapsed</span>
                  </div>
                  <div className="text-xl font-mono text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 font-bold">
                    {formatTime(activeSession.elapsedTime)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={resumeSession}
                  className="flex-1 px-3 py-2 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-medium text-sm rounded-lg flex items-center justify-center gap-1 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-green-500/25"
                >
                  <Play size={12} />
                  Resume
                </button>
                <button
                  onClick={finishSession}
                  className="flex-1 px-3 py-2 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-medium text-sm rounded-lg flex items-center justify-center gap-1 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-red-500/25"
                >
                  <CheckCircle size={12} />
                  End
                </button>
              </div>

              <button
                onClick={() => setActiveSession(null)}
                className="w-full mt-2 px-3 py-1.5 bg-gray-600/50 hover:bg-gray-600/70 text-gray-300 text-xs rounded-lg flex items-center justify-center gap-1 transition-all duration-300"
              >
                <ChevronLeft size={12} />
                Back to Sessions
              </button>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes pulse-slow {
            0%, 100% { opacity: 0.3; }
            50% { opacity: 0.8; }
          }
          @keyframes scale-in {
            0% { transform: scale(0.8); opacity: 0; }
            100% { transform: scale(1); opacity: 1; }
          }
          .animate-pulse-slow { animation: pulse-slow 3s ease-in-out infinite; }
          .animate-scale-in { animation: scale-in 0.3s ease-out; }
        `}</style>
      </div>
    );
  }

  // Enhanced Main Sessions View - Smaller
  return (
    <div className="h-full bg-gradient-to-br from-gray-950 via-gray-900 to-black text-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-10 -right-10 w-24 h-24 bg-yellow-400/5 rounded-full blur-2xl animate-float"></div>
        <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl animate-float-delayed"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-blue-500/3 rounded-full blur-2xl animate-pulse-slow"></div>
      </div>

      <div className="relative z-10 p-2 h-full overflow-y-auto custom-scrollbar">
        {/* Enhanced Header - Smaller */}
        <div className="mb-4 animate-slide-down">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-lg">
                <BookOpen className="text-yellow-400" size={18} />
              </div>
              <div>
                <h1 className="text-lg font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500">
                  Practice Sessions
                </h1>
                <p className="text-gray-400 text-xs">Build your coding skills systematically</p>
              </div>
            </div>
          </div>
        </div>

        {/* Enhanced Sessions Container - Clean Layout */}
        <div className="bg-gray-800/30 backdrop-blur-md rounded-xl border border-gray-700/50 shadow-xl animate-fade-in">
          <div className="p-1">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Trophy className="text-yellow-400" size={14} />
                Your Sessions
              </h2>
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-2.5 py-1 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white text-xs rounded-md flex items-center gap-1 transition-all duration-200 shadow-lg hover:shadow-blue-500/25"
              >
                <Plus size={10} />
                Create New
              </button>
            </div>

            {/* Enhanced Create Session Form - Clean Layout */}
            {showCreateForm && (
              <div className="bg-gray-700/50 backdrop-blur-sm rounded-lg p-3 mb-3 border border-gray-600/50 animate-scale-in">
                <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-1.5">
                  <Plus className="text-green-400" size={14} />
                  Create New Session
                </h3>
                
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-300 mb-1">Session Name</label>
                    <input
                      type="text"
                      value={sessionName}
                      onChange={(e) => setSessionName(e.target.value)}
                      className="w-full p-2 bg-gray-600/50 border border-gray-500/50 rounded-md text-xs text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                      placeholder="e.g., 'Arrays & Hashing'"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-300 mb-1">Questions</label>
                    <div className="space-y-2">
                      {questions.map((question, index) => (
                        <div key={index} className="bg-gray-600/30 backdrop-blur-sm p-2 rounded-md border border-gray-500/30">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-medium text-gray-300">Question {index + 1}</span>
                            {questions.length > 1 && (
                              <button
                                onClick={() => removeQuestion(index)}
                                className="text-red-400 hover:text-red-300 transition-colors p-0.5 hover:bg-red-400/10 rounded"
                              >
                                <X size={10} />
                              </button>
                            )}
                          </div>
                          
                          <div className="space-y-1">
                            <input
                              type="text"
                              value={question.name}
                              onChange={(e) => updateQuestion(index, 'name', e.target.value)}
                              className="w-full p-1.5 bg-gray-500/50 border border-gray-400/50 rounded text-xs text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all duration-200"
                              placeholder="Question name"
                            />
                            <input
                              type="url"
                              value={question.leetcodeUrl}
                              onChange={(e) => updateQuestion(index, 'leetcodeUrl', e.target.value)}
                              className="w-full p-1.5 bg-gray-500/50 border border-gray-400/50 rounded text-xs text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all duration-200"
                              placeholder="LeetCode URL"
                            />
                            <select
                              value={question.difficulty}
                              onChange={(e) => updateQuestion(index, 'difficulty', e.target.value as 'Easy' | 'Medium' | 'Hard')}
                              className="w-full p-1.5 bg-gray-500/50 border border-gray-400/50 rounded text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all duration-200"
                            >
                              <option value="Easy">Easy</option>
                              <option value="Medium">Medium</option>
                              <option value="Hard">Hard</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    <button
                      onClick={addQuestion}
                      className="w-full mt-2 p-2 border border-dashed border-gray-400/50 rounded text-xs text-gray-400 hover:border-gray-300/70 hover:text-gray-300 transition-all duration-200 hover:bg-gray-600/10"
                    >
                      + Add Another Question
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 mt-3">
                  <button
                    onClick={handleCreateSession}
                    className="flex-1 px-3 py-1.5 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-medium text-xs rounded-md transition-all duration-200 shadow-lg hover:shadow-green-500/25"
                  >
                    Create Session
                  </button>
                  <button
                    onClick={() => {
                      setShowCreateForm(false);
                      setSessionName('');
                      setQuestions([{ _id: '', name: '', leetcodeUrl: '', difficulty: 'Medium' }]);
                    }}
                    className="flex-1 px-3 py-1.5 bg-gray-600/50 hover:bg-gray-600/70 text-gray-300 font-medium text-xs rounded-md transition-all duration-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Enhanced Sessions List - Clean Layout */}
            <div className="space-y-2 min-h-[200px]">
              {sessionsLoading ? (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="h-20 bg-gray-700/30 rounded-lg border border-gray-700/50 animate-pulse"></div>
                  ))}
                </div>
              ) : sessions.length === 0 ? (
                <div className="text-center py-6 animate-fade-in">
                  <div className="w-12 h-12 mx-auto mb-2 bg-gradient-to-br from-gray-600/20 to-gray-700/20 rounded-full flex items-center justify-center">
                    <BookOpen className="text-gray-400" size={20} />
                  </div>
                  <p className="text-gray-400 text-sm font-medium mb-1">No sessions created yet</p>
                  <p className="text-gray-500 text-xs">Create your first session to start your coding journey!</p>
                </div>
              ) : (
                sessions.map((session, index) => (
                  <div 
                    key={session._id} 
                    className="bg-gray-700/40 backdrop-blur-sm rounded-lg p-3 border border-gray-600/50 hover:border-yellow-400/30 transition-all duration-300 group animate-slide-up"
                    style={{ animationDelay: `${index * 50}ms` }}
                  >
                    {/* Session Header */}
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="text-sm font-bold text-white flex-1 mr-2 truncate group-hover:text-yellow-100 transition-colors duration-300">
                        {session.name}
                      </h3>
                      <button
                        onClick={() => startSession(session)}
                        className="flex-shrink-0 px-3 py-1 bg-gradient-to-r from-yellow-500 to-orange-600 hover:from-yellow-600 hover:to-orange-700 text-white font-semibold text-xs rounded-md flex items-center gap-1 transition-all duration-200 shadow-lg hover:shadow-yellow-500/25"
                      >
                        <Play size={10} />
                        Start
                      </button>
                    </div>

                    {/* Session Stats */}
                    <div className="grid grid-cols-2 gap-3 mb-2">
                      <div className="flex items-center gap-1">
                        <Target className="text-blue-400 flex-shrink-0" size={10} />
                        <span className="text-xs text-gray-300">{session.questions.length} questions</span>
                      </div>
                      {session.completedQuestions !== undefined && (
                        <div className="flex items-center gap-1">
                          <CheckCircle className="text-green-400 flex-shrink-0" size={10} />
                          <span className="text-xs text-gray-300">{session.completedQuestions}/{session.questions.length} completed</span>
                        </div>
                      )}
                    </div>
                    
                    {/* Time Spent */}
                    {session.totalTimeSpent && (
                      <div className="flex items-center gap-1 mb-2">
                        <Clock className="text-blue-400 flex-shrink-0" size={10} />
                        <span className="text-xs text-blue-400">Total: {formatTime(session.totalTimeSpent)}</span>
                      </div>
                    )}
                    
                    {/* Progress Bar */}
                    {session.completedQuestions !== undefined && session.questions.length > 0 && (
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-xs text-gray-400">Progress</span>
                          <span className="text-xs text-gray-400">
                            {Math.round((session.completedQuestions / session.questions.length) * 100)}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-600/50 rounded-full h-1">
                          <div 
                            className="bg-gradient-to-r from-green-500 to-blue-500 h-1 rounded-full transition-all duration-500 ease-out"
                            style={{ 
                              width: `${(session.completedQuestions / session.questions.length) * 100}%` 
                            }}
                          ></div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Pagination */}
            {sessionTotalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-gray-700/50 mt-3">
                <button
                  onClick={() => goToPage(sessionPage - 1)}
                  disabled={sessionPage === 1 || sessionsLoading}
                  className="flex items-center gap-1 px-3 py-1.5 bg-gray-800/50 border border-gray-700 rounded-lg text-sm text-white disabled:opacity-30 disabled:cursor-not-allowed hover:border-yellow-400 transition"
                >
                  <ChevronLeft size={14} />
                  Prev
                </button>
                <span className="text-xs text-gray-400">
                  Page {sessionPage} of {sessionTotalPages}
                </span>
                <button
                  onClick={() => goToPage(sessionPage + 1)}
                  disabled={sessionPage === sessionTotalPages || sessionsLoading}
                  className="flex items-center gap-1 px-3 py-1.5 bg-gray-800/50 border border-gray-700 rounded-lg text-sm text-white disabled:opacity-30 disabled:cursor-not-allowed hover:border-yellow-400 transition"
                >
                  Next
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-15px) rotate(180deg); }
        }
        @keyframes float-delayed {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(15px) rotate(-180deg); }
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.8; }
        }
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slide-down {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes scale-in {
          0% { transform: scale(0.95); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        .animate-float { animation: float 6s ease-in-out infinite; }
        .animate-float-delayed { animation: float-delayed 8s ease-in-out infinite; }
        .animate-pulse-slow { animation: pulse-slow 3s ease-in-out infinite; }
        .animate-fade-in { animation: fade-in 0.6s ease-out; }
        .animate-slide-down { animation: slide-down 0.6s ease-out; }
        .animate-slide-up { animation: slide-up 0.6s ease-out; }
        .animate-scale-in { animation: scale-in 0.4s ease-out; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(55, 65, 81, 0.1); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: linear-gradient(to bottom, #fbbf24, #f59e0b); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: linear-gradient(to bottom, #f59e0b, #d97706); }
      `}</style>
    </div>
  );
}

export default PracticeSession;