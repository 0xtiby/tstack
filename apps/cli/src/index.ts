#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";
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

await program.parseAsync();
