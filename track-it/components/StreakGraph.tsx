import { useEffect, useState } from "react";
import { API_BASE_URL } from "~lib/api"
import { Flame, Calendar, TrendingUp } from "lucide-react";

interface StreakData {
  current: number;
  longest: number;
  lastActivityDate: string | null;
  history: Array<{
    date: string;
    questionsCompleted: number;
  }>;
}

interface StreakGraphProps {
  username: string;
}

export default function StreakGraph({ username }: StreakGraphProps) {
  const [streakData, setStreakData] = useState<StreakData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStreakData();
  }, [username]);

  const fetchStreakData = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/stats/${username}`);
      if (response.ok) {
        const data = await response.json();
        setStreakData(data.streak);
      }
    } catch (error) {
      console.error("Error fetching streak data:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-yellow-400/30 border-t-yellow-400 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  if (!streakData) {
    return null;
  }

  // Generate last 30 days of data
  const today = new Date();
  const last30Days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (29 - i));
    date.setHours(0, 0, 0, 0);
    return date;
  });

  // Create a map of activity dates
  const activityMap = new Map<string, number>();
  streakData.history?.forEach(entry => {
    const date = new Date(entry.date);
    date.setHours(0, 0, 0, 0);
    const dateStr = date.toISOString().split('T')[0];
    activityMap.set(dateStr, entry.questionsCompleted);
  });

  // Get the intensity for each day
  const dayData = last30Days.map(date => {
    const dateStr = date.toISOString().split('T')[0];
    const questions = activityMap.get(dateStr) || 0;
    return {
      date,
      dateStr,
      questions,
      isActive: questions > 0
    };
  });

  // Calculate intensity level (0-4) based on questions completed
  const getIntensity = (questions: number) => {
    if (questions === 0) return 0;
    if (questions === 1) return 1;
    if (questions <= 3) return 2;
    if (questions <= 5) return 3;
    return 4;
  };

  const getIntensityColor = (intensity: number) => {
    switch (intensity) {
      case 0: return "bg-gray-700/30 border-gray-700/20";
      case 1: return "bg-green-500/40 border-green-500/30";
      case 2: return "bg-green-500/60 border-green-500/40";
      case 3: return "bg-yellow-500/60 border-yellow-500/40";
      case 4: return "bg-orange-500/80 border-orange-500/60";
      default: return "bg-gray-700/30 border-gray-700/20";
    }
  };

  // Group days by week for better display
  const weeks = [];
  for (let i = 0; i < dayData.length; i += 7) {
    weeks.push(dayData.slice(i, i + 7));
  }

  return (
    <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-gradient-to-br from-orange-400/20 to-red-500/20 rounded-lg">
            <Flame className="text-orange-400" size={18} />
          </div>
          <h3 className="text-base font-semibold text-white">Streak</h3>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="text-lg font-bold text-orange-400">{streakData.current}</div>
            <div className="text-xs text-gray-400">Current</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-yellow-400">{streakData.longest}</div>
            <div className="text-xs text-gray-400">Best</div>
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-2">
          <Calendar size={12} />
          <span>Last 30 days</span>
        </div>
        
        <div className="space-y-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="flex gap-1">
              {week.map((day, dayIndex) => {
                const intensity = getIntensity(day.questions);
                const isToday = day.dateStr === today.toISOString().split('T')[0];
                
                return (
                  <div
                    key={dayIndex}
                    className={`flex-1 aspect-square rounded border-2 transition-all hover:scale-110 cursor-pointer relative group ${getIntensityColor(intensity)} ${isToday ? 'ring-2 ring-yellow-400 ring-offset-1 ring-offset-gray-900' : ''}`}
                    title={`${day.date.toLocaleDateString()}: ${day.questions} question${day.questions !== 1 ? 's' : ''}`}
                  >
                    {day.questions > 0 && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[8px] font-bold text-white opacity-80">
                          {day.questions}
                        </span>
                      </div>
                    )}
                    {/* Tooltip */}
                    <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-10 border border-gray-700">
                      {day.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {day.questions > 0 && ` • ${day.questions} question${day.questions !== 1 ? 's' : ''}`}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-700/50">
          <span>Less</span>
          <div className="flex gap-1">
            <div className="w-3 h-3 rounded border border-gray-700/20 bg-gray-700/30"></div>
            <div className="w-3 h-3 rounded border border-green-500/30 bg-green-500/40"></div>
            <div className="w-3 h-3 rounded border border-green-500/40 bg-green-500/60"></div>
            <div className="w-3 h-3 rounded border border-yellow-500/40 bg-yellow-500/60"></div>
            <div className="w-3 h-3 rounded border border-orange-500/60 bg-orange-500/80"></div>
          </div>
          <span>More</span>
        </div>
      </div>

      {/* Stats Summary */}
      {streakData.history && streakData.history.length > 0 && (
        <div className="pt-3 border-t border-gray-700/50">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-gray-400">
              <TrendingUp size={14} />
              <span>Total Activity Days</span>
            </div>
            <span className="text-white font-semibold">
              {streakData.history.length} day{streakData.history.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

