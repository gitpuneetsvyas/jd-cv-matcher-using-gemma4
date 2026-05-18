import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadDocuments, runMatch } from '../api/client';
import { useModel } from '../context/ModelContext';

export default function UploadPage() {
  const navigate = useNavigate();
  const { selectedModel, setBusy } = useModel();
  const [jdFile, setJdFile] = useState(null);
  const [cvFile, setCvFile] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const canSubmit = jdFile && cvFile;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError('');
    setBusy(true);
    setStatus('Uploading documents...');

    try {
      const upload = await uploadDocuments(jdFile, cvFile);
      setStatus(`Analyzing with ${selectedModel}... (may take 1-3 min)`);
      const match = await runMatch(upload.pair_id, selectedModel);
      if (!match.success) {
        throw new Error(match.error || 'Match failed');
      }
      navigate(`/match/${upload.pair_id}`, { state: { match } });
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.message;
      setError(msg);
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page upload-page">
      <h1>Upload Job Description & CV</h1>
      <p className="subtitle">
        Both files are required (PDF, DOCX, or TXT). Match score uses the selected Gemma model.
      </p>

      <form onSubmit={handleSubmit} className="upload-form">
        <div className="file-field">
          <label>Job Description (JD) *</label>
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(e) => setJdFile(e.target.files[0] || null)}
          />
          {jdFile && <span className="file-name">{jdFile.name}</span>}
        </div>

        <div className="file-field">
          <label>CV / Resume *</label>
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(e) => setCvFile(e.target.files[0] || null)}
          />
          {cvFile && <span className="file-name">{cvFile.name}</span>}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {status && <div className="alert alert-info">{status}</div>}

        <button type="submit" className="btn btn-primary" disabled={!canSubmit || !!status}>
          Upload & Run Match
        </button>
      </form>
    </div>
  );
}
