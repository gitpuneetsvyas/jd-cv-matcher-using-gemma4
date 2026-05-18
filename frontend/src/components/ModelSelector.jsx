import { useModel } from '../context/ModelContext';

export default function ModelSelector() {
  const { models, selectedModel, selectModel, loading, busy, ollamaOnline } =
    useModel();

  return (
    <div className="model-selector">
      <label htmlFor="modelSelect">Gemma model:</label>
      <select
        id="modelSelect"
        value={selectedModel}
        disabled={loading || busy || models.length === 0}
        onChange={(e) => selectModel(e.target.value)}
      >
        {models.length === 0 ? (
          <option value="">No models available</option>
        ) : (
          models.map((m) => (
            <option key={m.name} value={m.name}>
              {m.display_name} ({m.size})
            </option>
          ))
        )}
      </select>
      <span
        className={`status-dot ${ollamaOnline ? 'online' : 'offline'}`}
        title={ollamaOnline ? 'Ollama online' : 'Ollama offline'}
      />
    </div>
  );
}
