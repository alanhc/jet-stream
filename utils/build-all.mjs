#! /usr/bin/env node

import fs from "fs";
import { fileURLToPath } from "url";
import path from "path";

// Minimal helpers since we can't easily import from ../tests/helper.mjs relative to here without some work, 
// but actually we can just import from there if we want. 
// However, since this is in `utils/`, the relative path to `tests/helper.mjs` is `../tests/helper.mjs`.

import { logError, logCommand, runTest, sh, logInfo } from "../tests/helper.mjs";

const FILE_PATH = fileURLToPath(import.meta.url);
const SRC_DIR = path.dirname(path.dirname(FILE_PATH));

async function findPackageJsonFiles(dir, accumulator=[]) {
    const dirEntries = fs.readdirSync(dir, { withFileTypes: true });
    for (const dirent of dirEntries) {
        if (dirent.name === "node_modules" || dirent.name === ".git")
            continue;
        const fullPath = path.join(dir, dirent.name);
        if (dirent.isDirectory()) {
            // Ignore third-party git dirs.
            if (fs.existsSync(path.join(fullPath, ".git"))) {
                continue;
            }
            findPackageJsonFiles(fullPath, accumulator);
        } else if (dirent.name === "package.json") {
            accumulator.push(fullPath)
        }
    }
    return accumulator;
}

async function runBuilds() {
    const packageJsonFiles = await findPackageJsonFiles(SRC_DIR);
    let success = true;

    logInfo(`Found ${packageJsonFiles.length} package.json files`);

    // We build ALL of them that have a build script
    for (const file of packageJsonFiles) {
        const content = fs.readFileSync(file, "utf-8");
        const packageJson = JSON.parse(content);
        if (!packageJson.scripts?.build) {
            continue;
        }

        const dir = path.dirname(file);
        const relativeDir = path.relative(SRC_DIR, dir);
        const testName = `Building ./${relativeDir}:`;
        
        const buildTask = async () => {
            const oldCWD = process.cwd();
            try {
                logCommand("cd", dir);
                process.chdir(dir);
                await sh("npm", "ci");
                await sh("npm", "run", "build");
            } finally {
                process.chdir(oldCWD);
                // NO git reset --hard here!
            }
        };
        
        success &&= await runTest(testName, buildTask);
    }

    if (!success) {
        logError("One or more builds failed.");
        process.exit(1);
    }
}

setImmediate(runBuilds);
