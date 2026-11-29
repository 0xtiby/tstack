import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getCurrentUser } from '../lib/session.functions';
import { Button } from '../components/ui/button';
import { messages } from '../i18n';

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async () => {
    const user = await getCurrentUser();
    if (!user) throw redirect({ to: '/login' });
    return { user };
  },
  component: Outlet,
  errorComponent: () => (
    <div className="workspace">
      <main>
        <h1>{messages.account.loadFailed}</h1>
        <p role="alert">{messages.account.sessionFailed}</p>
        <Button onClick={() => window.location.reload()}>
          {messages.account.retry}
        </Button>
      </main>
    </div>
  ),
});
