#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";
import { login, logout, whoami } from "./auth.js";
import { health } from "./health.js";
import { en } from "./i18n/en.js";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const program = new Command()
  .name("tstack")
  .description(en.description)
  .version(version);

program.command("health").description(en.health.description).action(health);
const auth = program.command("auth").description(en.auth.description);
auth.command("login").description(en.auth.login).action(login);
auth.command("whoami").description(en.auth.whoami).action(whoami);
auth.command("logout").description(en.auth.logout).action(logout);

await program.parseAsync();
