import { useMemo, useState } from "react";
import api from "../api/client";

const starterPrompts = [
  "What should I pay first this week?",
  "How can I reduce next month's expenses?",
  "Am I at risk of missing any payments?",
  "How much should I keep ready for the next 7 days?",
  "Which overdue bills are most urgent?",
  "What is increasing my spending the most?",
  "What can I postpone safely this month?",
  "Give me a 3-step payment plan for this week."
];

export default function FinanceChatbot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);

  const history = useMemo(
    () => messages.map((m) => ({ role: m.role, content: m.content })).slice(-8),
    [messages]
  );

  const send = async (text) => {
    const message = String(text || input).trim();
    if (!message || loading) return;

    const nextMessages = [...messages, { role: "user", content: message }];
    const nextHistory = nextMessages.map((m) => ({ role: m.role, content: m.content })).slice(-8);
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const { data } = await api.post("/chat", { message, history: nextHistory });
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply || "No response generated." }]);
    } catch (_error) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "I could not respond right now. Please try again in a moment." }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-20">
      {open && (
        <div className="glass w-[360px] max-w-[92vw] h-[min(78vh,640px)] border border-slate-200 rounded-2xl shadow-soft mb-3 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
            <h3 className="font-semibold">Finance Assistant</h3>
            <button className="text-sm text-slate-500 hover:text-slate-700" onClick={() => setOpen(false)}>Close</button>
          </div>

          <div className="px-3 pt-3 shrink-0">
            <div className="rounded-xl px-3 py-2 text-sm bg-white border border-slate-200 text-slate-700">
              I am your DueFlow Finance Assistant. Ask me about payments, debt risks, or savings plans.
            </div>
          </div>

          <div className="px-3 py-3 flex-1 overflow-y-auto space-y-2">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "assistant" ? "bg-white border border-slate-200 text-slate-700" : "bg-brand text-white ml-8"
                }`}
              >
                {m.content}
              </div>
            ))}
            {loading && <p className="text-xs text-slate-500 px-1">Thinking...</p>}
          </div>

          <div className="px-3 pb-2 flex flex-wrap gap-2 max-h-28 overflow-y-auto shrink-0">
            {starterPrompts.map((p) => (
              <button
                key={p}
                onClick={() => send(p)}
                className="text-xs rounded-full border border-slate-300 px-2 py-1 hover:bg-slate-100"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="p-3 border-t border-slate-200 flex gap-2 shrink-0">
            <input
              className="flex-1 border rounded-lg px-3 py-2 text-sm"
              placeholder="Ask about your money plan..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") send();
              }}
            />
            <button onClick={() => send()} className="bg-brand text-white rounded-lg px-3 py-2 text-sm">
              Send
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        className="bg-brand text-white rounded-full w-14 h-14 shadow-soft flex items-center justify-center"
        aria-label="Open Finance Assistant"
        title="Finance Assistant"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
          <path d="M8 10h8" />
          <path d="M8 14h5" />
        </svg>
      </button>
    </div>
  );
}
