import { mkdir, writeFile } from "node:fs/promises";
import { render, toPlainText } from "@react-email/render";
import {
  changeEmail,
  deleteAccount,
  resetPassword,
  signIn,
  verification,
} from "../src/i18n/en.ts";

await mkdir("src/generated", { recursive: true });
for (const [name, copy] of Object.entries({
  "sign-in": signIn,
  verification,
  "change-email": changeEmail,
  "reset-password": resetPassword,
  "delete-account": deleteAccount,
})) {
  const html = await render(
    <html lang="en">
      <body
        style={{ fontFamily: "sans-serif", color: "#162136", margin: "32px" }}
      >
        <p>{copy.instruction}</p>
        {"action" in copy ? (
          <a href="DELETE_URL">{copy.action}</a>
        ) : (
          <strong style={{ fontSize: "32px", letterSpacing: "4px" }}>
            OTP_CODE
          </strong>
        )}
        <p>{copy.expiry}</p>
        <p style={{ color: "#526078" }}>{copy.footer}</p>
      </body>
    </html>,
  );
  await writeFile(
    `src/generated/${name}.ts`,
    `export const template = ${JSON.stringify({ subject: copy.subject, html, text: toPlainText(html) }, null, 2)};\n`,
  );
}
