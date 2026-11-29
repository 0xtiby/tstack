import { useHealth } from '@tstack/sdk/react';
import { Button } from '../../../components/ui/button';
import { messages } from '../../../i18n';

export function ApiStatus() {
  const query = useHealth({ query: { retry: false, staleTime: 30_000 } });
  return (
    <section className="status-card" aria-labelledby="api-heading">
      <div className="status-card-heading">
        <h2 id="api-heading">{messages.system.heading}</h2>
        <span
          className={`status-dot ${query.isSuccess ? 'connected' : ''}`}
          aria-hidden="true"
        />
      </div>
      <div aria-live="polite" role="status">
        {query.isPending ? (
          <>
            <h3>{messages.system.checking}</h3>
            <p>{messages.system.calling}</p>
          </>
        ) : query.isError ? (
          <>
            <h3>{messages.system.unavailable}</h3>
            <p>{messages.system.unavailableHint}</p>
          </>
        ) : (
          <>
            <h3>{messages.system.ready}</h3>
            <p>{messages.system.connected(query.data.storage)}</p>
          </>
        )}
      </div>
      <Button
        variant="outline"
        onClick={() => void query.refetch()}
        disabled={query.isFetching}
      >
        {query.isFetching ? messages.system.pending : messages.system.retry}
      </Button>
    </section>
  );
}
