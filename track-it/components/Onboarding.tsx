import { useState, useEffect } from "react";
import { API_BASE_URL } from "~lib/api"
import { Bell, Mail, Target, CheckCircle, ArrowRight, X } from "lucide-react";

interface OnboardingProps {
  username: string;
  onComplete: () => void;
}

export default function Onboarding({ username, onComplete }: OnboardingProps) {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [reminderFrequency, setReminderFrequency] = useState<"daily" | "weekly" | "biweekly" | "monthly">("daily");
  const [dailyGoal, setDailyGoal] = useState(2);
  const [focusTopics, setFocusTopics] = useState<string[]>([]);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [emailNotifications, setEmailNotifications] = useState({
    sessionSummary: true,
    weeklyReport: false,
    milestones: true
  });
  const [loading, setLoading] = useState(false);

  const commonTopics = [
    "Array", "String", "Hash Table", "Dynamic Programming", "Math", "Sorting",
    "Greedy", "Depth-First Search", "Binary Search", "Tree", "Breadth-First Search",
    "Two Pointers", "Stack", "Heap (Priority Queue)", "Graph", "Backtracking"
  ];

  const handleNext = () => {
    if (step < 4) {
      setStep(step + 1);
    } else {
      handleComplete();
    }
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          email: email || undefined,
          preferences: {
            practiceReminders: {
              enabled: remindersEnabled,
              frequency: reminderFrequency,
              time: reminderTime,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
            },
            emailNotifications,
            goals: {
              dailyQuestions: dailyGoal,
              weeklyQuestions: dailyGoal * 7,
              focusTopics
            }
          }
        })
      });

      if (response.ok) {
        onComplete();
      } else {
        console.error("Failed to complete onboarding");
      }
    } catch (error) {
      console.error("Error completing onboarding:", error);
    } finally {
      setLoading(false);
    }
  };

  const addTopic = () => {
    if (selectedTopic && !focusTopics.includes(selectedTopic)) {
      setFocusTopics([...focusTopics, selectedTopic]);
      setSelectedTopic("");
    }
  };

  const removeTopic = (topic: string) => {
    setFocusTopics(focusTopics.filter(t => t !== topic));
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl p-6 w-full max-w-md border border-gray-700/50 shadow-2xl animate-scale-in relative">
        {/* Progress Bar */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-gray-400">Step {step} of 4</span>
            <button
              onClick={onComplete}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
          </div>
          <div className="w-full bg-gray-700/50 rounded-full h-2">
            <div
              className="bg-gradient-to-r from-yellow-400 to-orange-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${(step / 4) * 100}%` }}
            />
          </div>
        </div>

        {/* Step 1: Email */}
        {step === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-gradient-to-br from-blue-400/20 to-purple-500/20 rounded-lg">
                <Mail className="text-blue-400" size={24} />
              </div>
              <h2 className="text-xl font-bold text-white">Email Setup</h2>
            </div>
            <p className="text-gray-300 text-sm">
              Enter your email to receive session summaries and practice reminders.
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Email Address (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@example.com"
                className="w-full px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotifications.sessionSummary}
                  onChange={(e) => setEmailNotifications({
                    ...emailNotifications,
                    sessionSummary: e.target.checked
                  })}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500"
                />
                Send session summary emails
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotifications.weeklyReport}
                  onChange={(e) => setEmailNotifications({
                    ...emailNotifications,
                    weeklyReport: e.target.checked
                  })}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500"
                />
                Send weekly progress reports
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotifications.milestones}
                  onChange={(e) => setEmailNotifications({
                    ...emailNotifications,
                    milestones: e.target.checked
                  })}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500"
                />
                Notify on milestones
              </label>
            </div>
          </div>
        )}

        {/* Step 2: Reminders */}
        {step === 2 && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-lg">
                <Bell className="text-yellow-400" size={24} />
              </div>
              <h2 className="text-xl font-bold text-white">Practice Reminders</h2>
            </div>
            <p className="text-gray-300 text-sm">
              Set up reminders to help you maintain your coding streak.
            </p>
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remindersEnabled}
                  onChange={(e) => setRemindersEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-yellow-500 focus:ring-yellow-500"
                />
                Enable practice reminders
              </label>
              
              {remindersEnabled && (
                <div className="space-y-3 pl-6 border-l-2 border-yellow-500/30">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Reminder Time
                    </label>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Frequency
                    </label>
                    <select
                      value={reminderFrequency}
                      onChange={(e) => setReminderFrequency(e.target.value as any)}
                      className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Bi-weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Goals */}
        {step === 3 && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-gradient-to-br from-green-400/20 to-emerald-500/20 rounded-lg">
                <Target className="text-green-400" size={24} />
              </div>
              <h2 className="text-xl font-bold text-white">Set Your Goals</h2>
            </div>
            <p className="text-gray-300 text-sm">
              Define your practice goals to track your progress.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Daily Question Goal
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={dailyGoal}
                  onChange={(e) => setDailyGoal(parseInt(e.target.value) || 2)}
                  className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Target: {dailyGoal * 7} questions per week
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Focus Topics (Optional)
                </label>
                <div className="flex gap-2 mb-2">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    className="flex-1 px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    <option value="">Select a topic...</option>
                    {commonTopics
                      .filter(topic => !focusTopics.includes(topic))
                      .map(topic => (
                        <option key={topic} value={topic}>{topic}</option>
                      ))}
                  </select>
                  <button
                    onClick={addTopic}
                    disabled={!selectedTopic}
                    className="px-4 py-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 rounded-lg text-green-400 text-sm transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Add
                  </button>
                </div>
                {focusTopics.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {focusTopics.map(topic => (
                      <span
                        key={topic}
                        className="px-3 py-1 bg-green-500/20 border border-green-500/30 rounded-full text-green-300 text-xs flex items-center gap-2"
                      >
                        {topic}
                        <button
                          onClick={() => removeTopic(topic)}
                          className="hover:text-green-100"
                        >
                          <X size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {step === 4 && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-gradient-to-br from-purple-400/20 to-pink-500/20 rounded-lg">
                <CheckCircle className="text-purple-400" size={24} />
              </div>
              <h2 className="text-xl font-bold text-white">Review & Complete</h2>
            </div>
            <div className="space-y-3 bg-gray-800/30 rounded-lg p-4 border border-gray-700/50">
              <div className="flex justify-between items-center">
                <span className="text-gray-300 text-sm">Email:</span>
                <span className="text-white text-sm font-medium">{email || "Not provided"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-300 text-sm">Reminders:</span>
                <span className="text-white text-sm font-medium">
                  {remindersEnabled ? `${reminderFrequency} at ${reminderTime}` : "Disabled"}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-300 text-sm">Daily Goal:</span>
                <span className="text-white text-sm font-medium">{dailyGoal} questions</span>
              </div>
              {focusTopics.length > 0 && (
                <div>
                  <span className="text-gray-300 text-sm block mb-1">Focus Topics:</span>
                  <div className="flex flex-wrap gap-1">
                    {focusTopics.map(topic => (
                      <span
                        key={topic}
                        className="px-2 py-0.5 bg-purple-500/20 border border-purple-500/30 rounded text-purple-300 text-xs"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex justify-between items-center mt-6 pt-4 border-t border-gray-700/50">
          <button
            onClick={() => setStep(Math.max(1, step - 1))}
            disabled={step === 1}
            className="px-4 py-2 bg-gray-700/50 hover:bg-gray-700/70 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-lg transition-all text-sm"
          >
            Previous
          </button>
          <button
            onClick={handleNext}
            disabled={loading}
            className="px-6 py-2 bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-500 hover:to-orange-600 text-black font-semibold rounded-lg transition-all text-sm flex items-center gap-2 disabled:opacity-50"
          >
            {step === 4 ? (
              loading ? "Saving..." : "Complete"
            ) : (
              <>
                Next
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

