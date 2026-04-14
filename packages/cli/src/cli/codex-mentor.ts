#!/usr/bin/env node
import { formatError, printUsage, runCli } from "./run-cli.js";

async function main() {
  try {
    const output = await runCli(process.argv.slice(2));
    process.stdout.write(`${output}\n`);
  } catch (error) {
    process.stderr.write(`${formatError(error)}\n\n${printUsage()}\n`);
    process.exitCode = 1;
  }
}

void main();
