import test from "node:test";
import assert from "node:assert/strict";
import { boundPhotoGap, chooseCapture, importSupport, photoStartGap, planImport, readTakeoutDate } from "../engine/import-policy.mjs";

test("Takeout photoTakenTime is distinct from EXIF and file time", () => {
  const json = { title: "door.jpg", photoTakenTime: { timestamp: "1450137600" }, creationTime: { timestamp: "1600000000" } };
  const takeout = readTakeoutDate(json, "door.jpg");
  assert.equal(takeout.status, "certain");
  assert.equal(takeout.capturedAt, "2015-12-15");
  assert.deepEqual(chooseCapture({ exif: "2014-01-02", takeout, fileModified: "2020-01-01" }), { capturedAt: "2014-01-02", dateSource: "exif" });
  assert.deepEqual(chooseCapture({ takeout, fileModified: "2020-01-01" }), { capturedAt: "2015-12-15", dateSource: "takeout_photo_taken" });
  assert.equal(readTakeoutDate({ title: "other.jpg", photoTakenTime: { timestamp: "1450137600" } }, "door.jpg").status, "uncertain");
  assert.equal(readTakeoutDate({ photoTakenTime: { timestamp: "1450137600" } }, "door.jpg").status, "uncertain");
  assert.equal(readTakeoutDate({ title: "", photoTakenTime: { timestamp: "1450137600" } }, "door.jpg").status, "uncertain");
  assert.equal(readTakeoutDate({ title: "door.jpg", creationTime: { timestamp: "1450137600" } }, "door.jpg").status, "uncertain");
  assert.deepEqual(chooseCapture({ fileModified: "2020-01-01" }), { capturedAt: null, dateSource: "missing" });
});

test("a sidecar matches only the photo beside it, including a nested folder", () => {
  const plan = planImport([
    { path: "Album/door.jpg", name: "door.jpg" },
    { path: "Album/door.jpg.json", name: "door.jpg.json" },
    { path: "Album/note.txt", name: "note.txt" },
    { path: "loose.png", name: "loose.png" },
    { path: "loose.png.supplemental-metadata.json", name: "loose.png.supplemental-metadata.json" },
  ]);
  assert.equal(plan.sidecars, 2);
  assert.equal(plan.other, 1);
  assert.equal(plan.images.find(item => item.name === "door.jpg").sidecar, "Album/door.jpg.json");
  assert.equal(plan.images.find(item => item.name === "loose.png").sidecar, "loose.png.supplemental-metadata.json");
});

test("a game starts only from a real photo that the package still references", () => {
  assert.equal(photoStartGap({ ready: 1 }), null);
  assert.equal(photoStartGap({ ready: 0, excluded: 2 }), "excluded");
  assert.equal(photoStartGap({ metadataOnly: 1 }), "metadata");
  assert.equal(photoStartGap({ rejected: 3 }), "unusable");
  assert.equal(photoStartGap({}), "none");
  assert.equal(boundPhotoGap(["sha256:a"], new Set(["sha256:a"])), null);
  assert.equal(boundPhotoGap([], new Set(["sha256:a"])), "unbound");
  assert.equal(boundPhotoGap(["sha256:a"], new Set()), "missing");
  assert.equal(boundPhotoGap(["sha256:a"], null), "unknown");
});

test("folder support is not claimed for albums, iOS, or Google Photos", () => {
  assert.equal(importSupport({ directoryPicker: true }).subfolders, "walked");
  assert.equal(importSupport({ webkitDirectory: true }).folder, true);
  assert.equal(importSupport({ webkitDirectory: true, ios: true }).folder, false);
  assert.equal(importSupport({ ios: true }).album, false);
  assert.equal(importSupport({ directoryPicker: true }).googlePhotos, false);
});
