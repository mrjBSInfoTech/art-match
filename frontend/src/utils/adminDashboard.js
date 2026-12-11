import { getCourseLabel } from "./courseFilter.js";

const definitions = [
  { name: "BS Architecture", color: "#ef2028" },
  { name: "BFA Painting", color: "#f6a400" },
  { name: "BFA Visual Communication", color: "#6366e8" },
  { name: "BS Interior Design", color: "#10b981" },
];

export function buildProgramDistribution(students = [], artworks = []) {
  const programs = definitions.map((program) => ({
    ...program,
    students: 0,
    artworks: 0,
  }));
  const programsByName = new Map(
    programs.map((program) => [program.name, program]),
  );
  const other = {
    name: "Other / Unspecified",
    color: "#64748b",
    students: 0,
    artworks: 0,
  };
  const safeStudents = Array.isArray(students) ? students : [];
  const safeArtworks = Array.isArray(artworks) ? artworks : [];
  const studentCourseById = new Map();

  for (const student of safeStudents) {
    if (student?.student_id != null && (student.course || student.program)) {
      studentCourseById.set(
        String(student.student_id),
        student.course || student.program,
      );
    }
  }

  for (const [records, field, id] of [
    [safeStudents, "students", "student_id"],
    [safeArtworks, "artworks", "artwork_id"],
  ]) {
    const seen = new Set();
    for (const record of records) {
      if (!record) continue;
      if (record[id] != null && seen.has(String(record[id]))) continue;
      if (record[id] != null) seen.add(String(record[id]));
      const rawCourse =
        record.course ||
        record.program ||
        (field === "artworks" && record.student_id != null
          ? studentCourseById.get(String(record.student_id))
          : "");
      const programName = getCourseLabel(rawCourse);
      const program = programsByName.get(programName) || other;
      program[field]++;
    }
  }

  return other.students || other.artworks ? [...programs, other] : programs;
}
