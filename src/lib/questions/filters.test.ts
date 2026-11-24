import { describe, expect, it } from "vitest";
import { filtersToQuery, parseQuestionFilters, questionWhere } from "./filters";

describe("parseQuestionFilters", () => {
  it("applies defaults", () => {
    expect(parseQuestionFilters({})).toEqual({ status: "active", owner: "all", page: 1 });
  });

  it("reads valid values and the first of repeated params", () => {
    expect(
      parseQuestionFilters({
        q: " joins ",
        type: "NUMERIC",
        difficulty: ["HARD", "EASY"],
        page: "3",
      }),
    ).toMatchObject({ q: "joins", type: "NUMERIC", difficulty: "HARD", page: 3 });
  });

  it("treats empty strings as 'no filter' and ignores garbage", () => {
    expect(
      parseQuestionFilters({
        bank: "",
        type: "BOGUS",
        status: "deleted",
        page: "-4",
        owner: "everyone",
      }),
    ).toEqual({ status: "active", owner: "all", page: 1 });
  });
});

describe("questionWhere", () => {
  const teacher = { id: "t1", role: "TEACHER" as const };

  it("always restricts to visible banks first", () => {
    const where = questionWhere(teacher, parseQuestionFilters({}));
    expect(where.AND).toEqual([
      {
        bank: {
          OR: [
            { ownerId: "t1" },
            { visibility: "SHARED", subject: { teachers: { some: { teacherId: "t1" } } } },
          ],
        },
      },
      { archived: false },
    ]);
  });

  it("combines every filter with AND", () => {
    const where = questionWhere(
      teacher,
      parseQuestionFilters({
        q: "join",
        bank: "b1",
        topic: "tp",
        type: "ESSAY",
        difficulty: "HARD",
        owner: "shared",
        status: "all",
      }),
    );
    expect(where.AND).toEqual(
      expect.arrayContaining([
        { bank: { ownerId: { not: "t1" } } },
        { bankId: "b1" },
        { topics: { some: { topicId: "tp" } } },
        { type: "ESSAY" },
        { difficulty: "HARD" },
        { stem: { contains: "join", mode: "insensitive" } },
      ]),
    );
    expect(where.AND).not.toContainEqual({ archived: false });
  });
});

describe("filtersToQuery", () => {
  it("omits defaults and keeps the rest", () => {
    const f = parseQuestionFilters({ type: "NUMERIC", page: "2" });
    expect(filtersToQuery(f)).toBe("?type=NUMERIC&page=2");
    expect(filtersToQuery(f, { page: 1 })).toBe("?type=NUMERIC");
    expect(filtersToQuery(parseQuestionFilters({}))).toBe("");
  });
});
