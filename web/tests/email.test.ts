import { expect, it } from "vitest";
import { render } from "@/lib/email";
it("renders placeholders and blanks unknown ones", () => {
  expect(render("Hi {{ student_name }}, {{x}}!", { student_name: "Asha" })).toBe("Hi Asha, !");
});
