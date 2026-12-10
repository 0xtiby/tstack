import { createFileRoute } from "@tanstack/react-router";
import { en } from "../i18n/en";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <section aria-labelledby="home-title">
      <p className="eyebrow">{en.appName}</p>
      <h1 id="home-title">{en.home.heading}</h1>
      <p>{en.home.description}</p>
    </section>
  );
}
