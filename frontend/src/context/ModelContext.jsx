import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getModels, switchModel as apiSwitchModel } from '../api/client';

const STORAGE_KEY = 'selectedGemmaModel';

const ModelContext = createContext(null);

export function ModelProvider({ children }) {
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState(
    () => localStorage.getItem(STORAGE_KEY) || 'gemma4:26b'
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ollamaOnline, setOllamaOnline] = useState(false);

  const loadModels = useCallback(async () => {
    try {
      const list = await getModels();
      setModels(list);
      if (list.length > 0) {
        const exists = list.some((m) => m.name === selectedModel);
        if (!exists) {
          const preferred =
            list.find((m) => m.name === 'gemma4:26b') || list[0];
          setSelectedModel(preferred.name);
          localStorage.setItem(STORAGE_KEY, preferred.name);
        }
      }
      setOllamaOnline(list.length > 0);
    } catch {
      setOllamaOnline(false);
    } finally {
      setLoading(false);
    }
  }, [selectedModel]);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const selectModel = async (name) => {
    setSelectedModel(name);
    localStorage.setItem(STORAGE_KEY, name);
    try {
      await apiSwitchModel(name);
    } catch {
      /* optional */
    }
  };

  return (
    <ModelContext.Provider
      value={{
        models,
        selectedModel,
        selectModel,
        loading,
        busy,
        setBusy,
        ollamaOnline,
        reloadModels: loadModels,
      }}
    >
      {children}
    </ModelContext.Provider>
  );
}

export function useModel() {
  const ctx = useContext(ModelContext);
  if (!ctx) throw new Error('useModel must be used within ModelProvider');
  return ctx;
}
