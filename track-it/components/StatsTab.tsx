import { useState, useEffect } from "react";
import { BarChart2, Calendar, Clock, Code, TrendingUp, Award } from "lucide-react";

interface Submission {
  _id: string;
  questionName: string;
  attempts: number;
  timeSpent: number;
  topics: string[];
  submittedAt: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

interface StatsTabProps {
  username: string;
}

export default function StatsTab({ username }: StatsTabProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAvailableMonths();
  }, [username]);

  useEffect(() => {
    if (selectedMonth || availableMonths.length > 0) {
      fetchSubmissions();
      fetchStats();
    }
  }, [selectedMonth, username]);

  const fetchAvailableMonths = async () => {
    try {
      const res = await fetch(`http://localhost:4000/api/submissions/user/${username}/months`);
      const months = await res.json();
      setAvailableMonths(months);
      if (months.length > 0 && !selectedMonth) {
        setSelectedMonth(months[0]);
      }
    } catch (err) {
      console.error("Failed to fetch months:", err);
    }
  };

  const fetchSubmissions = async () => {
    setLoading(true);
    try {
      const url = selectedMonth 
        ? `http://localhost:4000/api/submissions/user/${username}?month=${selectedMonth}`
        : `http://localhost:4000/api/submissions/user/${username}`;
      
      const res = await fetch(url);
      const data = await res.json();
      setSubmissions(data);
    } catch (err) {
      console.error("Failed to fetch submissions:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const url = selectedMonth
        ? `http://localhost:4000/api/submissions/user/${username}/stats?month=${selectedMonth}`
        : `http://localhost:4000/api/submissions/user/${username}/stats`;
      
      const res = await fetch(url);
      const data = await res.json();
      setStats(data);
    } catch (err) {
      console.error("Failed to fetch stats:", err);
    }
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatMonthDisplay = (monthStr: string) => {
    const [year, month] = monthStr.split('-');
    return new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long'
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-lg">
            <BarChart2 className="text-yellow-400" size={20} />
          </div>
          <h3 className="text-lg font-semibold text-white">Statistics</h3>
        </div>
      </div>

      {/* Month Selector */}
      <div className="flex items-center gap-3">
        <Calendar className="text-purple-400" size={18} />
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="flex-1 px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-purple-500 transition-colors"
        >
          <option value="">All Time</option>
          {availableMonths.map((month) => (
            <option key={month} value={month}>
              {formatMonthDisplay(month)}
            </option>
          ))}
        </select>
      </div>

      {/* Stats Overview */}
      {stats && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gradient-to-br from-blue-900/30 to-blue-800/30 rounded-xl p-4 border border-blue-500/30 hover:scale-105 transition-transform">
            <div className="flex items-center gap-2 mb-2">
              <Award className="text-blue-400" size={18} />
              <span className="text-blue-300 text-sm font-medium">Problems Solved</span>
            </div>
            <p className="text-2xl font-bold text-white">{stats.totalSubmissions || 0}</p>
          </div>

          <div className="bg-gradient-to-br from-green-900/30 to-green-800/30 rounded-xl p-4 border border-green-500/30 hover:scale-105 transition-transform">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="text-green-400" size={18} />
              <span className="text-green-300 text-sm font-medium">Avg Time</span>
            </div>
            <p className="text-2xl font-bold text-white">
              {formatTime(Math.round(stats.avgTime || 0))}
            </p>
          </div>

          <div className="bg-gradient-to-br from-purple-900/30 to-purple-800/30 rounded-xl p-4 border border-purple-500/30 hover:scale-105 transition-transform">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="text-purple-400" size={18} />
              <span className="text-purple-300 text-sm font-medium">Avg Attempts</span>
            </div>
            <p className="text-2xl font-bold text-white">
              {(stats.avgAttempts || 0).toFixed(1)}
            </p>
          </div>

          <div className="bg-gradient-to-br from-orange-900/30 to-orange-800/30 rounded-xl p-4 border border-orange-500/30 hover:scale-105 transition-transform">
            <div className="flex items-center gap-2 mb-2">
              <Code className="text-orange-400" size={18} />
              <span className="text-orange-300 text-sm font-medium">Total Time</span>
            </div>
            <p className="text-2xl font-bold text-white">
              {formatTime(stats.totalTime || 0)}
            </p>
          </div>
        </div>
      )}

      {/* Top Topics */}
      {stats?.topicCounts && Object.keys(stats.topicCounts).length > 0 && (
        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
          <h4 className="text-white font-semibold mb-3 flex items-center gap-2">
            <Code size={18} className="text-yellow-400" />
            Top Topics
          </h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(stats.topicCounts)
              .sort((a: any, b: any) => b[1] - a[1])
              .slice(0, 10)
              .map(([topic, count]: [string, any]) => (
                <span
                  key={topic}
                  className="px-3 py-1 bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 rounded-full text-sm text-purple-300 hover:scale-105 transition-transform"
                >
                  {topic} ({count})
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Submissions List */}
      <div className="space-y-3">
        <h4 className="text-white font-semibold flex items-center gap-2">
          <Clock size={18} className="text-blue-400" />
          Recent Submissions
        </h4>
        
        {loading ? (
          <div className="text-center py-8">
            <div className="w-8 h-8 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin mx-auto"></div>
          </div>
        ) : submissions.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <Code size={48} className="mx-auto mb-3 opacity-30" />
            <p>No submissions yet for this period</p>
          </div>
        ) : (
          submissions.map((sub) => (
            <div
              key={sub._id}
              className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50 hover:border-purple-500/50 transition-all hover:scale-[1.02]"
            >
              <div className="flex justify-between items-start mb-2">
                <h5 className="text-white font-medium">{sub.questionName}</h5>
                <span className="text-xs text-gray-400">{formatDate(sub.submittedAt)}</span>
              </div>
              
              <div className="grid grid-cols-2 gap-2 text-sm mb-3">
                <div className="flex items-center gap-2 text-gray-300">
                  <Clock size={14} className="text-blue-400" />
                  {formatTime(sub.timeSpent)}
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <TrendingUp size={14} className="text-green-400" />
                  {sub.attempts} attempt{sub.attempts !== 1 ? 's' : ''}
                </div>
              </div>

              {sub.topics && sub.topics.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {sub.topics.map((topic, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 bg-purple-500/20 border border-purple-500/30 rounded text-xs text-purple-300"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              )}

              {(sub.timeComplexity || sub.spaceComplexity) && (
                <div className="mt-2 pt-2 border-t border-gray-700/50 flex gap-4 text-xs text-gray-400">
                  {sub.timeComplexity && <span>Time: {sub.timeComplexity}</span>}
                  {sub.spaceComplexity && <span>Space: {sub.spaceComplexity}</span>}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}