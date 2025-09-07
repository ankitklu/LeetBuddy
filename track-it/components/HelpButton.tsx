import { useState } from "react"

export default function HelpButton() {
  const [open, setOpen] = useState(false)

  return (
    <div
      className="ml-2 px-3 py-1 rounded-md text-sm cursor-pointer 
                 bg-yellow-300 text-black font-medium hover:bg-yellow-400 transition"
      onClick={() => setOpen(!open)}>
      💡 Help in Coding
      {open && (
        <div className="absolute top-8 right-0 p-4 bg-white text-black rounded-lg shadow-xl w-64">
          <h3 className="font-bold text-sm mb-2">Coding Help</h3>
          <p className="text-xs">Here you can show hints, explanations, or even AI suggestions 🚀</p>
        </div>
      )}
    </div>
  )
}
