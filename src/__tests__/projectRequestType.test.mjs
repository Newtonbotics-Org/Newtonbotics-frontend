import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("ProjectRequest form requires Project or Startup selection and displays multi-stage status", () => {
  const reqPage = readFileSync(resolve(process.cwd(), "src/app/projectRequest/page.jsx"), "utf8");
  assert.ok(reqPage.includes("Request Type"));
  assert.ok(reqPage.includes("value: 'project'"));
  assert.ok(reqPage.includes("value: 'startup'"));
  assert.ok(reqPage.includes("Please select whether this request is a Project or a Startup."));
});

test("MemberActivityTabs and public Projects pages display Project/Startup classification", () => {
  const tabs = readFileSync(resolve(process.cwd(), "src/components/activity/MemberActivityTabs.jsx"), "utf8");
  assert.ok(tabs.includes("r.requestType"));

  const projectsList = readFileSync(resolve(process.cwd(), "src/app/Projects/page.jsx"), "utf8");
  assert.ok(projectsList.includes("project.requestType"));

  const projectDetail = readFileSync(resolve(process.cwd(), "src/app/Projects/[id]/page.jsx"), "utf8");
  assert.ok(projectDetail.includes("project.requestType"));
});
