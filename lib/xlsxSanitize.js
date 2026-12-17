import JSZip from "jszip";

// ExcelJS can't parse a worksheet drawing that's a chart (it only handles
// images) and crashes instead of skipping it. We never read charts or
// drawings, so strip them out before handing a file to ExcelJS.
export async function stripChartsAndDrawings(buffer) {
  const zip = await JSZip.loadAsync(buffer);

  const drawingPaths = Object.keys(zip.files).filter(
    (name) => /^xl\/drawings\//.test(name) || /^xl\/charts\//.test(name)
  );
  if (drawingPaths.length === 0) return buffer;

  for (const path of drawingPaths) {
    zip.remove(path);
  }

  const worksheetPaths = Object.keys(zip.files).filter((name) =>
    /^xl\/worksheets\/sheet\d+[.]xml$/.test(name)
  );

  for (const sheetPath of worksheetPaths) {
    const sheetFile = zip.file(sheetPath);
    if (!sheetFile) continue;

    const xml = await sheetFile.async("string");
    const stripped = xml.replace(/<drawing\b[^>]*\/>/g, "");
    if (stripped !== xml) zip.file(sheetPath, stripped);

    const relsPath = sheetPath.replace(
      /^xl\/worksheets\/(sheet\d+)[.]xml$/,
      "xl/worksheets/_rels/$1.xml.rels"
    );
    const relsFile = zip.file(relsPath);
    if (!relsFile) continue;

    const relsXml = await relsFile.async("string");
    const strippedRels = relsXml.replace(
      /<Relationship[^>]*Type="[^"]*\/(?:drawing|chart)"[^>]*\/>/g,
      ""
    );
    if (strippedRels !== relsXml) zip.file(relsPath, strippedRels);
  }

  return zip.generateAsync({ type: "nodebuffer" });
}
