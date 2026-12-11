import { useState, useEffect } from "react";
import { API_BASE_URL } from "~lib/api"
import { Settings as SettingsIcon, Mail, Bell, Target, X, Save } from "lucide-react";

interface SettingsProps {
  username: string;
  onClose: () => void;
  onUpdate: () => void;
}

export default function Settings({ username, onClose, onUpdate }: SettingsProps) {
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
  const [saving, setSaving] = useState(false);

  const commonTopics = [
    "Array", "String", "Hash Table", "Dynamic Programming", "Math", "Sorting",
    "Greedy", "Depth-First Search", "Binary Search", "Tree", "Breadth-First Search",
    "Two Pointers", "Stack", "Heap (Priority Queue)", "Graph", "Backtracking"
  ];

  useEffect(() => {
    fetchPreferences();
  }, [username]);

  const fetchPreferences = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/preferences/${username}`);
      if (response.ok) {
        const data = await response.json();
        if (data.preferences) {
          const prefs = data.preferences;
          setEmail(data.email || "");
          setRemindersEnabled(prefs.practiceReminders?.enabled || false);
          setReminderTime(prefs.practiceReminders?.time || "09:00");
          setReminderFrequency(prefs.practiceReminders?.frequency || "daily");
          setDailyGoal(prefs.goals?.dailyQuestions || 2);
          setFocusTopics(prefs.goals?.focusTopics || []);
          setEmailNotifications({
            sessionSummary: prefs.emailNotifications?.sessionSummary !== false,
            weeklyReport: prefs.emailNotifications?.weeklyReport || false,
            milestones: prefs.emailNotifications?.milestones !== false
          });
        }
      }
    } catch (error) {
      console.error("Error fetching preferences:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/preferences/${username}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          },
          email: email || undefined
        })
      });

      if (response.ok) {
        onUpdate();
        onClose();
      } else {
        console.error("Failed to update preferences");
      }
    } catch (error) {
      console.error("Error updating preferences:", error);
    } finally {
      setSaving(false);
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

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50">
        <div className="bg-gray-800 rounded-xl p-6">
          <div className="w-6 h-6 border-2 border-yellow-400/30 border-t-yellow-400 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 animate-fade-in overflow-y-auto">
      <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl p-6 w-full max-w-lg border border-gray-700/50 shadow-2xl animate-scale-in my-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-blue-400/20 to-purple-500/20 rounded-lg">
              <SettingsIcon className="text-blue-400" size={24} />
            </div>
            <h2 className="text-xl font-bold text-white">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors p-1 hover:bg-gray-700/50 rounded-lg"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar pr-2">
          {/* Email Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="text-blue-400" size={18} />
              <h3 className="text-base font-semibold text-white">Email</h3>
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your.email@example.com"
              className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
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

          {/* Reminders Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="text-yellow-400" size={18} />
              <h3 className="text-base font-semibold text-white">Practice Reminders</h3>
            </div>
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

          {/* Goals Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Target className="text-green-400" size={18} />
              <h3 className="text-base font-semibold text-white">Goals</h3>
            </div>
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

        {/* Footer */}
        <div className="flex gap-3 mt-6 pt-4 border-t border-gray-700/50">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700/50 hover:bg-gray-700/70 text-white rounded-lg transition-all text-sm"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-semibold rounded-lg transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                Saving...
              </>
            ) : (
              <>
                <Save size={16} />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

