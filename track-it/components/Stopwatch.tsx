import { useEffect, useState, useRef } from "react"

export default function Stopwatch({
  verdict,
  buttonClicked,
  question,
}: {
  verdict: string
  buttonClicked: string
  question: string
}) {
  const [elapsed, setElapsed] = useState(0)
  const [isRunning, setIsRunning] = useState(false)
  const [prevQuestion, setPrevQuestion] = useState<string | null>(null)
  const intervalRef = useRef<number | null>(null) // <-- changed here

  const formatElapsed = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    return [hrs, mins, secs].map((v) => v.toString().padStart(2, "0")).join(":")
  }

  const startTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = window.setInterval(() => {
      setElapsed((prev) => prev + 1)
    }, 1000)
    setIsRunning(true)
  }

  const stopTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = null
    setIsRunning(false)
  }

  // reset when new question comes
  useEffect(() => {
    if (question && question !== prevQuestion) {
      stopTimer()
      setElapsed(0)
      setPrevQuestion(question)
      startTimer()
    }
  }, [question])

  // pause automatically when Accepted + Submit
  useEffect(() => {
    if (verdict === "Accepted" && buttonClicked === "Submit") {
      stopTimer()
    }
  }, [verdict, buttonClicked])

  // cleanup
  useEffect(() => {
    return () => stopTimer()
  }, [])

  return (
    <div>
      <p>
        <b>Timer: </b>
        <span style={{ color: !isRunning ? "red" : "white" }}>
          {formatElapsed(elapsed)}
        </span>
      </p>
    </div>
  )
}