import { globSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";

const deletion = new URL("/delete-account", process.env.WEB_URL).href;

function message({ file, time }: { file: string; time: Date }) {
  const [instruction, action] = readFileSync(file, "utf8").split(/\r?\n\r?\n/);
  const link = action?.split(" ").at(-1);
  const code = action?.match(/^\d{6}$/)?.[0];
  if (!code && !link?.startsWith(`${deletion}#`)) return "";

  return `<article><small>${time.toUTCString()}</small>
    <p>${instruction.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p>
    ${code ? `<strong>${code}</strong>` : `<a href="${encodeURI(link!)}">Review account deletion</a>`}
  </article>`;
}

createServer((req, res) => {
  if (req.url !== "/") return res.writeHead(404).end();
  const messages = globSync("apps/api/.alchemy/mail/email/*/email-text/*.txt")
    .map((file) => ({ file, time: statSync(file).mtime }))
    .sort((a, b) => b.time.getTime() - a.time.getTime())
    .slice(0, 10)
    .map(message)
    .join("");

  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    "Referrer-Policy": "no-referrer",
  });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Emails · TStack</title><style>
    body{font:16px/1.4 system-ui;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#10162a}
    article{border-top:1px solid #ddd;padding:1rem 0}small{color:#536078}
    strong{font: bold 2rem monospace;user-select:all}a{color:#4935df}
    </style><a href="/" style="float:right">Refresh</a><h2>Dev emails</h2>
    ${messages || "No emails yet."}`);
}).listen(Number(process.env.PORT), "127.0.0.1");
