export default function Header({ campaign, wsConnected }) {
  const isRunning = campaign?.status === 'running'

  return (
    <header className="flex items-center justify-between px-6 py-3.5 border-b border-slate-800/80 bg-slate-900/95 backdrop-blur sticky top-0 z-10">

      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-sm shadow-lg shadow-indigo-900/50">
          📞
        </div>
        <div>
          <h1 className="text-white font-bold text-sm leading-tight tracking-tight">Robocall AI</h1>
          <p className="text-slate-600 text-xs">Orchestration Engine</p>
        </div>
      </div>

      {/* Center — AI pipeline stages */}
      <div className="hidden md:flex items-center gap-1.5 text-xs">
        {[
          { label: 'Listen',  sub: 'Whisper STT' },
          { label: 'Think',   sub: 'Llama-3 LLM' },
          { label: 'Speak',   sub: 'TTS API'      },
        ].map((stage, i) => (
          <div key={stage.label} className="flex items-center gap-1.5">
            <div className={`flex flex-col items-center px-3 py-1.5 rounded-lg border transition-all duration-500 ${
              isRunning
                ? 'border-indigo-500/60 bg-indigo-950/70 shadow-[0_0_12px_rgba(99,102,241,0.25)]'
                : 'border-slate-800 bg-slate-800/50'
            }`}>
              <span className={`font-semibold transition-colors duration-500 ${isRunning ? 'text-indigo-300' : 'text-slate-600'}`}>
                {stage.label}
              </span>
              <span className={`text-[10px] font-mono transition-colors duration-500 ${isRunning ? 'text-indigo-500/80' : 'text-slate-700'}`}>
                {stage.sub}
              </span>
            </div>
            {i < 2 && (
              <svg className={`w-4 h-4 transition-colors duration-500 ${isRunning ? 'text-indigo-600' : 'text-slate-800'}`} fill="none" viewBox="0 0 24 24">
                <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6"/>
              </svg>
            )}
          </div>
        ))}
      </div>

      {/* Right — status indicators */}
      <div className="flex items-center gap-2">
        {/* WS status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
          wsConnected
            ? 'bg-slate-800/60 border-slate-700/50 text-slate-400'
            : 'bg-slate-800/40 border-slate-800 text-slate-600'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full transition-colors ${wsConnected ? 'bg-emerald-500' : 'bg-slate-600'}`} />
          <span>{wsConnected ? 'Live' : 'Offline'}</span>
        </div>

        {/* Agent status */}
        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all duration-300 ${
          isRunning
            ? 'bg-emerald-950/70 border-emerald-800/60 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
            : 'bg-slate-800/60 border-slate-700/50 text-slate-500'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
          <span>{isRunning ? `Running  ·  PID ${campaign.pid}` : 'Agent Idle'}</span>
        </div>
      </div>
    </header>
  )
}
