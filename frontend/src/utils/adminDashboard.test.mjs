import test from "node:test";
import assert from "node:assert/strict";
import { buildProgramDistribution } from "./adminDashboard.js";

test("program chart matches full canonical course names with commas, shorthand aliases, and deduplicates records", () => {
  const students = [
    { student_id: 1, course: "Bachelor of Fine Arts, Major in Painting" },
    { student_id: "1", course: "BFA Painting" },
    { student_id: 2, course: "Bachelor of Fine Arts, Major in Visual Communication" },
    { student_id: 3, course: "Bachelor of Science in Architecture" },
    { student_id: 4, course: "Bachelor of Science in Interior Design" },
    { student_id: 5, course: "BFA Advertising Arts" },
    { student_id: 6, course: "B.F.A., Major in Painting" },
    { student_id: 7, course: "Bachelor of Science in Fine Arts" },
  ];
  const artworks = [
    { artwork_id: 8, course: "Bachelor of Fine Arts, Major in Painting" },
    { artwork_id: 8, course: "BFA Painting" },
    { artwork_id: 9, course: "Bachelor of Fine Arts, Major in Visual Communication" },
    { artwork_id: 10, student_id: 2, course: "" },
  ];

  const programs = buildProgramDistribution(students, artworks);

  assert.equal(programs.find((item) => item.name === "BFA Painting").students, 2);
  assert.equal(programs.find((item) => item.name === "BFA Painting").artworks, 1);
  assert.equal(
    programs.find((item) => item.name === "BFA Visual Communication").students,
    2,
  );
  assert.equal(
    programs.find((item) => item.name === "BFA Visual Communication").artworks,
    2,
  );
  assert.equal(programs.find((item) => item.name === "BS Architecture").students, 1);
  assert.equal(programs.find((item) => item.name === "BS Interior Design").students, 1);
  assert.equal(programs.find((item) => item.name === "Other / Unspecified").students, 1);
  assert.equal(programs.reduce((sum, item) => sum + item.students, 0), 7);
  assert.equal(programs.reduce((sum, item) => sum + item.artworks, 0), 3);
  assert.ok(
    buildProgramDistribution([], []).every(
      (item) => item.students === 0 && item.artworks === 0,
    ),
  );
});
