import { createFileRoute, Link } from '@tanstack/react-router';
import { ApiStatus } from '../features/system';
import { ThemeSelect } from '../components/theme-select';
import { messages } from '../i18n';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <div className="workspace">
      <header className="topbar">
        <a className="wordmark" href="/">
          tstack<span>/</span>
        </a>
        <ThemeSelect />
        <Link to="/account" className="environment">
          {messages.home.account}
        </Link>
      </header>
      <main>
        <p className="eyebrow">{messages.home.eyebrow}</p>
        <h1>
          {messages.home.heading}
          <br />
          <span>{messages.home.accent}</span>
        </h1>
        <p className="intro">{messages.home.intro}</p>
        <ApiStatus />
        <div className="foundation">
          <span>TanStack Start</span>
          <span>Effect</span>
          <span>SQLite</span>
          <span>Orval SDK</span>
        </div>
      </main>
      <footer>{messages.home.footer}</footer>
    </div>
  );
}
