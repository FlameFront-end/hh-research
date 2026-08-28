#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const CONFIG = {
  downloadsDir: process.env.HH_DOWNLOADS_DIR || path.join(os.homedir(), "Downloads"),
  projectDir: process.env.HH_RESEARCH_DIR || __dirname,
  scanExistingOnStart: true,
  settleMs: 1200
};

const ROUTES = [
  /^recruiter_cto_initial(?: \(\d+\))?\.json$/i,
  /^candidates(?: \(\d+\))?\.json$/i,
  /^candidates(?: \(\d+\))?\.csv$/i,
  /^per-query(?: \(\d+\))?\.json$/i,
  /^unique-candidates(?: \(\d+\))?\.json$/i,
  /^analytics(?: \(\d+\))?\.json$/i,
  /^report(?: \(\d+\))?\.md$/i,
  /^checkpoint(?: \(\d+\))?\.json$/i,
  /^run(?: \(\d+\))?\.log$/i
];

const pending = new Map();

function timestamp() { return new Date().toISOString(); }
function log(level, message, data) { console.log("[HH watcher] [" + timestamp() + "] [" + level + "] " + message, data || ""); }
function routeFor(fileName) { return ROUTES.find(function (pattern) { return pattern.test(fileName); }); }
function runDate() { return new Date().toISOString().slice(0, 10); }
function destinationPath(fileName) {
  const parsed = path.parse(fileName);
  const resultDir = path.join(CONFIG.projectDir, "results", runDate());
  fs.mkdirSync(resultDir, { recursive: true });
  let candidate = path.join(resultDir, fileName);
  let index = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(resultDir, parsed.name + " (" + index + ")" + parsed.ext);
    index += 1;
  }
  return candidate;
}
function isCompleteFile(fileName) {
  if (/\.crdownload$|\.download$|\.part$/i.test(fileName)) return false;
  return Boolean(routeFor(fileName));
}
function moveIfReady(fileName) {
  if (!isCompleteFile(fileName) || pending.has(fileName)) return;
  const source = path.join(CONFIG.downloadsDir, fileName), route = routeFor(fileName);
  pending.set(fileName, setTimeout(function () {
    pending.delete(fileName);
    try {
      if (!fs.existsSync(source)) return;
      const firstSize = fs.statSync(source).size;
      setTimeout(function () {
        try {
          if (!fs.existsSync(source) || fs.statSync(source).size !== firstSize) return moveIfReady(fileName);
          const target = destinationPath(fileName);
          fs.renameSync(source, target);
          log("OK", "Файл перемещён.", { file: fileName, destination: target });
        } catch (error) { log("ERROR", "Не удалось переместить файл.", { file: fileName, error: error.message }); }
      }, CONFIG.settleMs);
    } catch (error) { log("ERROR", "Не удалось проверить файл.", { file: fileName, error: error.message }); }
  }, 50));
}
function scan() {
  fs.readdirSync(CONFIG.downloadsDir).filter(isCompleteFile).forEach(moveIfReady);
}

fs.mkdirSync(path.join(CONFIG.projectDir, "results"), { recursive: true });
log("INFO", "Watcher запущен.", { downloadsDir: CONFIG.downloadsDir, projectDir: CONFIG.projectDir, scanExistingOnStart: CONFIG.scanExistingOnStart });
if (CONFIG.scanExistingOnStart) scan();
fs.watch(CONFIG.downloadsDir, function (event, fileName) {
  const name = fileName && fileName.toString();
  if (name) { log("INFO", "Обнаружено изменение в Downloads.", { event: event, file: name }); moveIfReady(name); }
});
log("INFO", "Ожидаю новые выгрузки. Для остановки нажмите Ctrl+C.");
