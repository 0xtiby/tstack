import { useHealthGetHealthSuspense } from "@tstack/sdk/react-query";
import { en } from "../../../../i18n/en";

export function HealthPage() {
  const { data } = useHealthGetHealthSuspense();

  return (
    <section aria-labelledby="health-title">
      <h1 id="health-title">{en.health.heading}</h1>
      <p>{en.health.description}</p>
      <dl>
        <dt>{en.health.status}</dt>
        <dd>{data.data.status}</dd>
      </dl>
    </section>
  );
}

export function HealthPageSkeleton() {
  return (
    <section aria-busy="true" aria-label={en.health.heading}>
      <p role="status">{en.health.pending}</p>
      <div className="health-skeleton" aria-hidden="true" />
    </section>
  );
}
