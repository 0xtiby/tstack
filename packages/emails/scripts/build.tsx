import { mkdir, writeFile } from "node:fs/promises";
import { render, toPlainText } from "@react-email/render";
import { signIn } from "../src/i18n/en.ts";

const html = await render(
  <html lang="en">
    <body
      style={{ fontFamily: "sans-serif", color: "#162136", margin: "32px" }}
    >
      <p>{signIn.instruction}</p>
      <strong style={{ fontSize: "32px", letterSpacing: "4px" }}>
        OTP_CODE
      </strong>
      <p>{signIn.expiry}</p>
      <p style={{ color: "#526078" }}>{signIn.footer}</p>
    </body>
  </html>,
);
await mkdir("src/generated", { recursive: true });
await writeFile(
  "src/generated/sign-in.ts",
  `export const template = ${JSON.stringify({ subject: signIn.subject, html, text: toPlainText(html) }, null, 2)};\n`,
);
