#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

new Command()
  .name("tstack")
  .description("Command-line client for the TStack SaaS API.")
  .version(version)
  .parse();
