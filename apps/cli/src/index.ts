#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";
import { health } from "./health.js";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const program = new Command()
  .name("tstack")
  .description("Command-line client for the TStack SaaS API.")
  .version(version);

program.command("health").description("Check API health.").action(health);

await program.parseAsync();
