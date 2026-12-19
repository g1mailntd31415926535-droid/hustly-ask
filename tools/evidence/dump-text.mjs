// Prints the text of each PDF page (skipping pages given in SKIP) so quotes can be checked by hand.
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readFileSync } from "node:fs";
const [pdfPath, ...skip] = process.argv.slice(2);
const doc = await getDocument({ data: new Uint8Array(readFileSync(pdfPath)), verbosity: 0 }).promise;
console.log("pages", doc.numPages);
for (let p = 1; p <= doc.numPages; p++) {
  if (skip.includes(String(p))) { console.log(`=== page ${p} skipped`); continue; }
  const page = await doc.getPage(p);
  const tc = await page.getTextContent();
  let out = "", lastY = null;
  for (const it of tc.items) {
    const y = Math.round(it.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 2) out += "\n";
    out += it.str; lastY = y;
  }
  console.log(`=== page ${p}\n${out}`);
}
