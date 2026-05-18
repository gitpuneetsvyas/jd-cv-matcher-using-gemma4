import { Link } from 'react-router-dom';
import ModelSelector from './ModelSelector';

export default function AppHeader() {
  return (
    <header className="app-header">
      <div className="header-left">
        <Link to="/" className="logo">
          JD-CV Matcher
        </Link>
        <span className="tagline">Gemma 4 powered hiring assistant</span>
      </div>
      <ModelSelector />
    </header>
  );
}
