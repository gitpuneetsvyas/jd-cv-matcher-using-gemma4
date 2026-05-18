import { useEffect, useRef, useState } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { useModel } from '../context/ModelContext';
import { useInterviewSocket } from '../hooks/useInterviewSocket';
import ModelVerificationBadge from '../components/ModelVerificationBadge';

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function InterviewPage() {
  const { pairId } = useParams();
  const location = useLocation();
  const { selectedModel, setBusy } = useModel();
  const autoStart = location.state?.autoStart === true;

  const {
    messages,
    timeRemaining,
    sessionEnded,
    sessionReady,
    lockedModel,
    awaitingFirstQuestion,
    isStarting,
    startInterview,
    sendMessage,
    resetSession,
  } = useInterviewSocket(pairId);

  const [input, setInput] = useState('');
  const [displayTime, setDisplayTime] = useState(0);
  const [startError, setStartError] = useState('');
  const [launching, setLaunching] = useState(false);
  const bottomRef = useRef(null);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    setDisplayTime(timeRemaining);
  }, [timeRemaining]);

  useEffect(() => {
    if (!sessionReady || sessionEnded || displayTime <= 0) return;
    const t = setInterval(() => {
      setDisplayTime((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [sessionReady, sessionEnded, displayTime]);

  const beginInterview = async () => {
    setStartError('');
    resetSession();
    setLaunching(true);
    setBusy(true);
    try {
      await startInterview(pairId, selectedModel);
    } catch (err) {
      setStartError(err.message || 'Failed to start interview');
      resetSession();
    } finally {
      setLaunching(false);
      setBusy(false);
    }
  };

  useEffect(() => {
    if (autoStart && pairId && !autoStartedRef.current) {
      autoStartedRef.current = true;
      beginInterview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, pairId]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim() || sessionEnded || awaitingFirstQuestion) return;
    try {
      sendMessage(input.trim());
      setInput('');
    } catch (err) {
      setStartError(err.message);
    }
  };

  const handleRetry = () => {
    setStartError('');
    resetSession();
    autoStartedRef.current = false;
    beginInterview();
  };

  const isLoading = launching || isStarting || (sessionReady && awaitingFirstQuestion);
  const showStartPanel = !sessionReady && !isLoading && !launching;
  const showFailed = startError && !sessionReady && !isLoading;

  return (
    <div className="page interview-page">
      <div className="interview-header">
        <h1>AI Interview</h1>
        {lockedModel && (
          <span className="locked-model">Model: {lockedModel}</span>
        )}
        {sessionReady && displayTime > 0 && (
          <span className={`timer ${displayTime < 60 ? 'timer-warning' : ''}`}>
            {formatTime(displayTime)}
          </span>
        )}
      </div>

      {startError && !showFailed && (
        <div className="alert alert-error">{startError}</div>
      )}

      {showStartPanel && (
        <div className="start-panel">
          <p>
            Start a timed interview using <strong>{selectedModel}</strong>. Questions
            are based on your uploaded JD and CV.
          </p>
          <button type="button" className="btn btn-primary" onClick={beginInterview}>
            Begin Interview
          </button>
          <Link to={`/match/${pairId}`} className="btn btn-link">
            Back to results
          </Link>
        </div>
      )}

      {isLoading && (
        <div className="start-panel">
          <div className="spinner" aria-hidden="true" />
          <p className="loading-text">
            {launching || isStarting
              ? 'Connecting and starting interview session...'
              : 'Generating first question with Gemma (1–3 min on large models)...'}
          </p>
          <p className="loading-hint">Please keep this tab open.</p>
        </div>
      )}

      {showFailed && (
        <div className="start-panel">
          <div className="alert alert-error">{startError}</div>
          <button type="button" className="btn btn-primary" onClick={handleRetry}>
            Retry Interview
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              resetSession();
              setStartError('');
              autoStartedRef.current = false;
            }}
          >
            Begin manually
          </button>
          <Link to={`/match/${pairId}`} className="btn btn-link">
            Back to results
          </Link>
        </div>
      )}

      {sessionReady && (
        <>
          <div className="chat-messages">
            {messages.length === 0 && (
              <p className="loading-text">Waiting for interviewer...</p>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`message message-${msg.role}`}>
                <div className="message-content">{msg.content}</div>
                {msg.verification && (
                  <ModelVerificationBadge verification={msg.verification} />
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {!sessionEnded ? (
            <form className="chat-input" onSubmit={handleSend}>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  awaitingFirstQuestion
                    ? 'Waiting for first question...'
                    : 'Type your answer...'
                }
                disabled={awaitingFirstQuestion}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!input.trim() || awaitingFirstQuestion}
              >
                Send
              </button>
            </form>
          ) : (
            <div className="alert alert-info">
              Interview ended. <Link to="/">Start a new session</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
