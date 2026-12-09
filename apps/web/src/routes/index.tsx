import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <section aria-labelledby="home-title">
      <p className="eyebrow">TStack</p>
      <h1 id="home-title">Web application</h1>
      <p>A starting point for your application.</p>
    </section>
  );
}
