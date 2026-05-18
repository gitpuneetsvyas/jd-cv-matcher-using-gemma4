import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 300000,
});

export async function getHealth() {
  const { data } = await api.get('/health');
  return data;
}

export async function getModels() {
  const { data } = await api.get('/models');
  return data;
}

export async function switchModel(modelName) {
  const { data } = await api.post('/models/switch', { model_name: modelName });
  return data;
}

export async function uploadDocuments(jdFile, cvFile) {
  const form = new FormData();
  form.append('jd', jdFile);
  form.append('cv', cvFile);
  const { data } = await api.post('/documents/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function runMatch(pairId, modelName) {
  const { data } = await api.post(`/match/${pairId}`, { model_name: modelName });
  return data;
}

export async function getMatch(pairId, history = false) {
  const { data } = await api.get(`/match/${pairId}`, {
    params: history ? { history: true } : {},
  });
  return data;
}

export default api;
