import { Routes, Route } from 'react-router-dom';
import AppHeader from './components/AppHeader';
import UploadPage from './pages/UploadPage';
import MatchResultPage from './pages/MatchResultPage';
import InterviewPage from './pages/InterviewPage';

export default function App() {
  return (
    <div className="app">
      <AppHeader />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/match/:pairId" element={<MatchResultPage />} />
          <Route path="/interview/:pairId" element={<InterviewPage />} />
        </Routes>
      </main>
    </div>
  );
}
