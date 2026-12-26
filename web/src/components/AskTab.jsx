import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from '../api'
import VoiceNote from './VoiceNote'

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who took the most wickets?',
  'What is the current score?',
  'What is the run rate?',
  'How many boundaries have been hit?',
  'What happened in the last over?',
  'What is the target?',
]

const MAX_VOICE_SECONDS = 30

function explainSpeechError(code) {
  switch (code) {
    case 'not-allowed':
      return 'Microphone permission was blocked. Allow mic access in your browser site settings (lock icon in the address bar) and try again.'
    case 'service-not-allowed':
      return 'Speech recognition is blocked in this browser window. Open http://127.0.0.1:8000 in Chrome or Edge, or type your question.'
    case 'network':
      return 'Browser speech service is unreachable (common offline or inside embedded preview browsers). Open http://127.0.0.1:8000 in Chrome or Edge, or type your question.'
    case 'audio-capture':
      return 'No microphone was detected. Check that a mic is connected and selected as your Windows default input.'
    case 'no-speech':
      return 'No speech detected yet — try speaking closer to your microphone or type your question.'
    case 'language-not-supported':
      return 'Speech recognition does not support the selected language in this browser. Please type your question.'
    case 'aborted':
      return ''
    default:
      return `Voice recognition failed (${code || 'unknown error'}). Open http://127.0.0.1:8000 in Chrome or Edge, or type your question.`
  }
}

export default function AskTab({ matchId }) {
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [voiceSent, setVoiceSent] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [voiceNoteHint, setVoiceNoteHint] = useState('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])
  const [openProof, setOpenProof] = useState({})

  const recognitionRef = useRef(null)
  const micTriggerRef = useRef(null)
  const levelRef = useRef(0)
  const audioCtxRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const meterRafRef = useRef(0)
  const transcriptRef = useRef('')
  const userStoppedRef = useRef(false)
  const langFallbackUsedRef = useRef(false)
  const pendingSendTimerRef = useRef(null)
  const sentTimerRef = useRef(null)
  const recordingRef = useRef(false)
  recordingRef.current = recording

  const SpeechRecognition = useMemo(() => {
    if (typeof window === 'undefined') return null
    return window.SpeechRecognition || window.webkitSpeechRecognition || null
  }, [])

  const stopAudioMeter = useCallback(() => {
    window.cancelAnimationFrame(meterRafRef.current)
    meterRafRef.current = 0
    levelRef.current = 0
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }, [])

  const startAudioMeter = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!recordingRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      mediaStreamRef.current = stream
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      const tick = () => {
        if (!recordingRef.current) return
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const centered = (data[i] - 128) / 128
          sumSq += centered * centered
        }
        const rms = Math.sqrt(sumSq / data.length)
        levelRef.current = Math.min(1, rms * 3.8)
        meterRafRef.current = window.requestAnimationFrame(tick)
      }
      tick()
    } catch {
      // Waveform gracefully idles when getUserMedia is unavailable or denied.
      // SpeechRecognition itself surfaces any real permission/device error.
    }
  }, [])

  const teardownRecognition = useCallback(
    (abort = false) => {
      window.clearTimeout(pendingSendTimerRef.current)
      pendingSendTimerRef.current = null
      const rec = recognitionRef.current
      recognitionRef.current = null
      if (rec) {
        rec.onresult = null
        rec.onerror = null
        rec.onend = null
        try {
          if (abort) rec.abort()
          else rec.stop()
        } catch {
          // Ignore already-stopped recognition instances
        }
      }
      stopAudioMeter()
    },
    [stopAudioMeter],
  )

  useEffect(() => {
    return () => {
      teardownRecognition(true)
      window.clearTimeout(sentTimerRef.current)
    }
  }, [teardownRecognition])

  const submitQuestion = useCallback(
    async (qText) => {
      const cleaned = qText.trim()
      if (!cleaned) return false
      setError('')
      setLoading(true)
      try {
        const res = await apiFetch(`/api/matches/${matchId}/ask`, {
          method: 'POST',
          body: JSON.stringify({ question: cleaned }),
        })
        setHistory((prev) => [{ id: Date.now(), question: cleaned, ...res }, ...prev])
        setQuestion('')
        return true
      } catch (err) {
        setError(err.message || 'Could not answer right now')
        return false
      } finally {
        setLoading(false)
      }
    },
    [matchId],
  )

  const startRecognitionSession = useCallback(
    (lang) => {
      if (!SpeechRecognition) return
      const recognition = new SpeechRecognition()
      recognition.lang = lang
      recognition.continuous = true
      recognition.interimResults = true
      recognition.maxAlternatives = 1
      recognitionRef.current = recognition

      recognition.onresult = (event) => {
        let finalText = ''
        let interimText = ''
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i]
          const piece = result?.[0]?.transcript || ''
          if (result.isFinal) finalText += piece
          else interimText += piece
        }
        const combined = `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim()
        transcriptRef.current = combined
        setLiveTranscript(combined)
        setQuestion(combined)
        if (combined) setVoiceNoteHint('')
      }

      recognition.onerror = (event) => {
        const code = event?.error
        if (code === 'language-not-supported' && !langFallbackUsedRef.current && lang !== 'en-US') {
          langFallbackUsedRef.current = true
          teardownRecognition(true)
          startRecognitionSession('en-US')
          return
        }
        if (code === 'no-speech' && recordingRef.current && !userStoppedRef.current) {
          setVoiceNoteHint('Still listening — speak clearly into your mic.')
          return
        }
        if (code === 'aborted' && userStoppedRef.current) return

        const message = explainSpeechError(code)
        userStoppedRef.current = true
        teardownRecognition(true)
        setRecording(false)
        setLiveTranscript('')
        setVoiceNoteHint('')
        if (message) setError(message)
      }

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return
        // If the browser stopped listening automatically before user pressed Send/Discard,
        // keep the bar open only if we have text waiting to send; otherwise stop cleanly.
        recognitionRef.current = null
        if (!userStoppedRef.current && recordingRef.current) {
          if (transcriptRef.current.trim()) {
            stopAudioMeter()
            setVoiceNoteHint('Paused — tap Send to ask or Discard to cancel.')
          } else {
            stopAudioMeter()
            setRecording(false)
            setVoiceNoteHint('')
            setError('No speech detected. Try speaking closer to your microphone or type your question.')
          }
        }
      }

      try {
        recognition.start()
      } catch (err) {
        teardownRecognition(true)
        setRecording(false)
        setLiveTranscript('')
        setError(
          err?.message
            ? `Could not start voice input: ${err.message}`
            : 'Could not start voice input. Please type your question.',
        )
      }
    },
    [SpeechRecognition, teardownRecognition, stopAudioMeter],
  )

  function handleVoiceStart() {
    if (!SpeechRecognition || recording || loading) return
    setError('')
    setVoiceNoteHint('')
    setVoiceSent(false)
    setLiveTranscript('')
    transcriptRef.current = ''
    userStoppedRef.current = false
    langFallbackUsedRef.current = false
    setRecording(true)

    const preferredLang =
      typeof navigator !== 'undefined' && navigator.language
        ? navigator.language
        : 'en-US'
    startRecognitionSession(preferredLang)
    startAudioMeter()
  }

  function handleVoiceDiscard() {
    userStoppedRef.current = true
    teardownRecognition(true)
    setRecording(false)
    setLiveTranscript('')
    setVoiceNoteHint('')
    transcriptRef.current = ''
  }

  function handleVoiceSend() {
    userStoppedRef.current = true
    const capturedNow = transcriptRef.current.trim()

    if (capturedNow) {
      teardownRecognition(false)
      setRecording(false)
      setLiveTranscript('')
      setVoiceNoteHint('')
      setVoiceSent(true)
      window.clearTimeout(sentTimerRef.current)
      sentTimerRef.current = window.setTimeout(() => setVoiceSent(false), 1200)
      submitQuestion(capturedNow)
      return
    }

    // Give the browser a brief window to flush a final `onresult` after stop().
    const rec = recognitionRef.current
    stopAudioMeter()
    setRecording(false)
    setVoiceNoteHint('')
    if (rec) {
      try {
        rec.stop()
      } catch {
        // Ignore stop errors
      }
      pendingSendTimerRef.current = window.setTimeout(() => {
        const trailing = transcriptRef.current.trim()
        teardownRecognition(true)
        setLiveTranscript('')
        if (trailing) {
          setVoiceSent(true)
          window.clearTimeout(sentTimerRef.current)
          sentTimerRef.current = window.setTimeout(() => setVoiceSent(false), 1200)
          submitQuestion(trailing)
        } else {
          setError('No speech detected — try speaking closer to your mic or check browser mic permissions.')
        }
      }, 350)
    } else {
      teardownRecognition(true)
      setLiveTranscript('')
      setError('No speech detected — try speaking closer to your mic or check browser mic permissions.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] p-5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-lg font-bold text-[#ffffff] dark:text-white">Ask the match</h3>
          <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]">
            SQL GROUNDED
          </span>
        </div>
        <p className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa] mb-4">
          Every number comes strictly from parameterised SQL on the current game. Weather, ages, and predictions are refused.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            submitQuestion(question)
          }}
          className="relative flex items-center gap-2"
        >
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            maxLength={240}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Who is the top scorer?"
            disabled={recording}
            className="flex-1 min-w-0 h-11 rounded-full border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-4 text-sm text-[#ffffff] dark:text-white placeholder:text-[#aaaaaa] disabled:opacity-0 transition-opacity"
          />
          {SpeechRecognition && (
            <VoiceNote
              inlineTrigger
              triggerRef={micTriggerRef}
              recording={recording}
              sent={voiceSent}
              disabled={loading}
              onRecordStart={handleVoiceStart}
            />
          )}
          <button
            type="submit"
            disabled={loading || recording || !question.trim()}
            className="h-11 px-5 rounded-full bg-[#1250c4] hover:bg-[#0d3f9e] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer shrink-0"
          >
            {loading ? '...' : 'Ask'}
          </button>

          {SpeechRecognition && (
            <VoiceNote
              levelRef={levelRef}
              recording={recording}
              sent={voiceSent}
              triggerRef={micTriggerRef}
              maxDuration={MAX_VOICE_SECONDS}
              onDiscard={handleVoiceDiscard}
              onSend={handleVoiceSend}
            />
          )}
        </form>

        {(recording || liveTranscript || voiceNoteHint) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 px-1 text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
            <span className="truncate">
              {liveTranscript
                ? `“${liveTranscript}”`
                : voiceNoteHint || 'Listening… speak your question, then tap ↑ to ask.'}
            </span>
            {recording && (
              <span className="font-mono-label text-[10px] uppercase tracking-wider shrink-0 text-[#aaaaaa]">
                Esc to cancel
              </span>
            )}
          </div>
        )}

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => submitQuestion(q)}
              className="text-xs font-medium px-3 py-1 rounded-full bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#2f2f38] hover:bg-[#1250c4]/15 text-[#689df6] dark:text-[#689df6] transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-[#f8e7ea] border border-red-200 px-3.5 py-2 text-xs text-[#883b49] animate-error-shake"
          >
            {error}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {history.map((item) => (
          <div
            key={item.id}
            className={`rounded-2xl border p-4 ${
              item.refused
                ? 'border-amber-200 bg-[#faf2dd]/60 dark:bg-amber-950/30 dark:border-amber-800'
                : 'border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13]'
            }`}
          >
            <div className="text-xs font-medium text-[#aaaaaa] dark:text-[#aaaaaa] mb-1">
              Q: {item.question}
            </div>
            <p className="text-sm font-semibold text-[#ffffff] dark:text-white">
              {item.answer}
            </p>
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() =>
                  setOpenProof((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                }
                className="text-xs font-bold text-[#689df6] dark:text-[#689df6] hover:underline cursor-pointer"
              >
                {openProof[item.id] ? 'Hide "How I know this"' : 'How I know this'}
              </button>
              {openProof[item.id] && (
                <div className="mt-2 rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3 text-xs font-mono-label text-[#ffffff] dark:text-[#ffffff] overflow-x-auto">
                  <div><strong>intent:</strong> {item.intent}</div>
                  <div className="mt-1 whitespace-pre-wrap"><strong>data:</strong> {JSON.stringify(item.data, null, 2)}</div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
