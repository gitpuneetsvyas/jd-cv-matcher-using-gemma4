import { useEffect, useState } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { getMatch, runMatch } from '../api/client';
import { useModel } from '../context/ModelContext';
import ModelVerificationBadge from '../components/ModelVerificationBadge';

export default function MatchResultPage() {
  const { pairId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedModel, setBusy } = useModel();
  const [match, setMatch] = useState(location.state?.match || null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(!location.state?.match);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const hist = await getMatch(pairId, true);
        setHistory(hist.history || []);
        if (!match) {
          const latest = await getMatch(pairId);
          setMatch(latest);
        }
      } catch (err) {
        if (!match) setError(err.response?.data?.error || err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId]);

  const handleRerun = async () => {
    setRerunning(true);
    setBusy(true);
    setError('');
    try {
      const result = await runMatch(pairId, selectedModel);
      setMatch(result);
      const hist = await getMatch(pairId, true);
      setHistory(hist.history || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setRerunning(false);
      setBusy(false);
    }
  };

  if (loading) return <div className="page">Loading match results...</div>;
  if (!match) return <div className="page alert alert-error">{error || 'No results'}</div>;

  const score = match.overall_score;
  const eligible = match.eligible;

  return (
    <div className="page match-page">
      <h1>Match Results</h1>

      <div className="score-card">
        <div className={`score-circle ${eligible ? 'eligible' : 'not-eligible'}`}>
          <span className="score-value">{score}</span>
          <span className="score-label">/ 100</span>
        </div>
        <div className="score-meta">
          <p>
            Threshold: <strong>{match.threshold}</strong> —{' '}
            {eligible ? (
              <span className="text-success">Eligible for interview</span>
            ) : (
              <span className="text-muted">Not eligible for interview</span>
            )}
          </p>
          <p>
            Model: <strong>{match.model_used}</strong>
          </p>
          <ModelVerificationBadge verification={match.model_verification} />
        </div>
      </div>

      <div className="breakdown">
        <div className="metric">
          <span>Skills</span>
          <strong>{match.skills_score}</strong>
        </div>
        <div className="metric">
          <span>Experience</span>
          <strong>{match.experience_score}</strong>
        </div>
        <div className="metric">
          <span>Education</span>
          <strong>{match.education_score}</strong>
        </div>
      </div>

      {match.summary && <p className="summary">{match.summary}</p>}

      <div className="lists">
        <div>
          <h3>Strengths</h3>
          <ul>
            {(match.strengths || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Gaps</h3>
          <ul>
            {(match.gaps || []).map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="actions">
        <button
          className="btn btn-secondary"
          onClick={handleRerun}
          disabled={rerunning}
        >
          {rerunning ? 'Re-running...' : `Re-run with ${selectedModel}`}
        </button>
        {eligible && (
          <button
            className="btn btn-primary"
            onClick={() =>
              navigate(`/interview/${pairId}`, { state: { autoStart: true } })
            }
          >
            Start AI Interview
          </button>
        )}
        <Link to="/" className="btn btn-link">
          New upload
        </Link>
      </div>

      {history.length > 1 && (
        <div className="history-table">
          <h3>Match history (compare models)</h3>
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Score</th>
                <th>Eligible</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id}>
                  <td>{row.model_used}</td>
                  <td>{row.overall_score}</td>
                  <td>{row.overall_score >= row.threshold ? 'Yes' : 'No'}</td>
                  <td>{new Date(row.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
