const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const MAX_LINES = 150;

function collect(target, files) {
  const full = path.join(ROOT, target);
  if (!fs.existsSync(full)) return;
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    files.push(full);
    return;
  }
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const relative = path.join(target, entry.name);
    if (entry.isDirectory()) collect(relative, files);
    else if (entry.isFile()) files.push(path.join(ROOT, relative));
  }
}

function countLines(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.length;
}

const files = [];
for (const target of ["index.html", "css", "js", "tests"]) collect(target, files);

const results = files
  .map((file) => ({
    name: path.relative(ROOT, file).split(path.sep).join("/"),
    lines: countLines(file),
  }))
  .sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));

console.log("Five longest files:");
for (const { name, lines } of results.slice(0, 5)) {
  console.log(`${String(lines).padStart(4)}  ${name}`);
}

const over = results.filter((r) => r.lines > MAX_LINES);
if (over.length) {
  console.error(`\nFiles over ${MAX_LINES} lines:`);
  for (const { name, lines } of over) console.error(`  ${name} (${lines} lines)`);
  process.exit(1);
}
