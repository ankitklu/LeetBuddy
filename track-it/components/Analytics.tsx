import { useEffect, useState } from "react";
import { API_BASE_URL } from "~lib/api"
import { TrendingUp, BarChart3, PieChart, Target } from "lucide-react";

interface AnalyticsProps {
  username: string;
}

interface TopicStats {
  topic: string;
  count: number;
  avgTime: number;
  avgAttempts: number;
}

interface DifficultyStats {
  difficulty: string;
  count: number;
  percentage: number;
}

export default function Analytics({ username }: AnalyticsProps) {
  const [topicStats, setTopicStats] = useState<TopicStats[]>([]);
  const [difficultyStats, setDifficultyStats] = useState<DifficultyStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, [username]);

  const fetchAnalytics = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/submissions/user/${username}/stats`);
      if (response.ok) {
        const data = await response.json();
        
        // Process topic statistics
        if (data.topicCounts) {
          const topics = Object.entries(data.topicCounts)
            .map(([topic, count]: [string, any]) => ({
              topic,
              count,
              avgTime: 0, // Would need additional aggregation
              avgAttempts: 0
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
          setTopicStats(topics);
        }

        // Process difficulty distribution
        const total = (data.easyCount || 0) + (data.mediumCount || 0) + (data.hardCount || 0);
        if (total > 0) {
          setDifficultyStats([
            {
              difficulty: "Easy",
              count: data.easyCount || 0,
              percentage: ((data.easyCount || 0) / total) * 100
            },
            {
              difficulty: "Medium",
              count: data.mediumCount || 0,
              percentage: ((data.mediumCount || 0) / total) * 100
            },
            {
              difficulty: "Hard",
              count: data.hardCount || 0,
              percentage: ((data.hardCount || 0) / total) * 100
            }
          ]);
        }
      }
    } catch (error) {
      console.error("Error fetching analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case "Easy": return "from-green-500 to-emerald-500";
      case "Medium": return "from-yellow-500 to-orange-500";
      case "Hard": return "from-red-500 to-pink-500";
      default: return "from-gray-500 to-gray-600";
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Topic Analysis */}
      {topicStats.length > 0 && (
        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 bg-gradient-to-br from-purple-400/20 to-pink-500/20 rounded-lg">
              <PieChart className="text-purple-400" size={18} />
            </div>
            <h3 className="text-base font-semibold text-white">Top Topics</h3>
          </div>
          <div className="space-y-2">
            {topicStats.map((stat, index) => {
              const maxCount = Math.max(...topicStats.map(s => s.count));
              const widthPercent = (stat.count / maxCount) * 100;
              
              return (
                <div key={index} className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-300 font-medium">{stat.topic}</span>
                    <span className="text-white font-semibold">{stat.count}</span>
                  </div>
                  <div className="w-full bg-gray-700/50 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500`}
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Difficulty Distribution */}
      {difficultyStats.length > 0 && (
        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 bg-gradient-to-br from-blue-400/20 to-cyan-500/20 rounded-lg">
              <BarChart3 className="text-blue-400" size={18} />
            </div>
            <h3 className="text-base font-semibold text-white">Difficulty Distribution</h3>
          </div>
          <div className="space-y-3">
            {difficultyStats.map((stat, index) => (
              <div key={index} className="space-y-1">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-300 font-medium flex items-center gap-2">
                    <Target size={12} className={`text-${stat.difficulty === 'Easy' ? 'green' : stat.difficulty === 'Medium' ? 'yellow' : 'red'}-400`} />
                    {stat.difficulty}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-white font-semibold">{stat.count}</span>
                    <span className="text-gray-400 text-xs">({stat.percentage.toFixed(1)}%)</span>
                  </div>
                </div>
                <div className="w-full bg-gray-700/50 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${getDifficultyColor(stat.difficulty)} rounded-full transition-all duration-500`}
                    style={{ width: `${stat.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Performance Trends */}
      <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-1.5 bg-gradient-to-br from-green-400/20 to-emerald-500/20 rounded-lg">
            <TrendingUp className="text-green-400" size={18} />
          </div>
          <h3 className="text-base font-semibold text-white">Performance Trends</h3>
        </div>
        <div className="text-sm text-gray-400 text-center py-4">
          <p>Track your progress over time</p>
          <p className="text-xs mt-1">Coming soon: Weekly and monthly trend charts</p>
        </div>
      </div>
    </div>
  );
}

