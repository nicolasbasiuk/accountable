import type { Page } from "@playwright/test";
import { API_PORT, api, dialog, expect, open, panel, test } from "./support";

type Deal = {
  id: number;
  name: string;
  stage: string;
  organization: { id: number; name: string };
  contact: { id: number; name: string } | null;
};
type Board = { columns: { stage: string; cards: { id: number }[] }[] };

/** Ben's sign-in, for changes made while Alice has the page (U8). */
async function asBen(page: Page) {
  const answer = await page.request.post(
    `http://127.0.0.1:${API_PORT}/api/teammates/ben/sign-in`,
    { data: {} },
  );
  const { token } = (await answer.json()) as { token: string };
  return { Authorization: `Bearer ${token}` };
}

const items = (page: Page) => panel(page, "Timeline").getByRole("listitem");

test("a record Alice adds says who added it, and who last changed it once Ben has", async ({
  page,
}) => {
  await open(page, "/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await dialog(page).getByLabel("Name").fill("Zenith Robotics");
  await dialog(page).getByRole("button", { name: "Add organization" }).click();
  await expect(dialog(page)).toBeHidden();
  await page.getByRole("link", { name: "Zenith Robotics" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Zenith Robotics" }),
  ).toBeVisible();
  await expect(page.getByText("Added by Alice Moreau")).toBeVisible();
  await expect(page.getByText(/Last changed by/)).toHaveCount(0);

  const id = page.url().split("/").pop();
  const edited = await page.request.patch(
    `http://127.0.0.1:${API_PORT}/api/organizations/${id}`,
    { headers: await asBen(page), data: { industry: "Robotics" } },
  );
  expect(edited.ok()).toBe(true);
  await page.reload();
  await expect(page.getByText("Added by Alice Moreau")).toBeVisible();
  await expect(page.getByText("Last changed by Ben Carter")).toBeVisible();
});

test("a sample record says it was added by Sample data, and nothing else", async ({
  page,
}) => {
  for (const address of ["/organizations/1", "/contacts/1", "/deals/1"]) {
    await open(page, address);
    await expect(page.getByText("Added by Sample data")).toBeVisible();
    await expect(page.getByText(/Last changed by/)).toHaveCount(0);
  }
});

test("entries name who added them, on each timeline and on the dashboard", async ({
  page,
}) => {
  const deal = (await api<Deal[]>(page, "/deals")).find(
    ({ stage, contact }) => stage === "proposal" && contact,
  )!;
  await open(page, `/deals/${deal.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  await dialog(page).getByText("Call", { exact: true }).click();
  await dialog(page).getByLabel("Description").fill("Agreed the next steps");
  await dialog(page).getByLabel("Follow up on").fill("2026-11-27");
  await dialog(page).getByRole("button", { name: "Log activity" }).click();
  await expect(dialog(page)).toBeHidden();

  for (const address of [
    `/deals/${deal.id}`,
    `/contacts/${deal.contact!.id}`,
    `/organizations/${deal.organization.id}`,
  ]) {
    await open(page, address);
    await expect(
      items(page).filter({ hasText: "Agreed the next steps" }),
    ).toContainText("by Alice Moreau");
  }

  await open(page, "/");
  await expect(
    panel(page, "Follow-ups")
      .getByRole("listitem")
      .filter({ hasText: "Agreed the next steps" }),
  ).toContainText("by Alice Moreau");
  await expect(
    panel(page, "Recent activity")
      .getByRole("listitem")
      .filter({ hasText: "Agreed the next steps" }),
  ).toContainText("by Alice Moreau");
});

test("a move names who made it, and its Undo names who undid it", async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, "/deals");
  const board = await api<Board>(page, "/board");
  const dragged = board.columns.find(({ stage }) => stage === "qualified")!
    .cards[0]!.id;
  const target = board.columns.find(({ stage }) => stage === "proposal")!
    .cards[0]!.id;
  const deal = deals.find(({ id }) => id === dragged)!;

  // Alice moves it on the pipeline.
  await open(page, "/pipeline");
  const card = (id: number) =>
    page
      .getByRole("article")
      .filter({ has: page.locator(`a[href="/deals/${id}"]`) });
  await expect(card(dragged)).toBeVisible();
  const from = (await card(dragged).boundingBox())!;
  const to = (await card(target).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    from.x + from.width / 2 + 8,
    from.y + from.height / 2 + 2,
    { steps: 4 },
  );
  await expect(card(dragged)).toHaveCSS("position", "fixed");
  const answered = page.waitForResponse((answer) =>
    answer.url().endsWith("/move"),
  );
  await page.mouse.move(to.x + to.width / 2, to.y + 4, { steps: 12 });
  await page.mouse.move(to.x + to.width / 2, to.y + 5);
  await page.mouse.up();
  const { stage_change } = (await (await answered).json()) as {
    stage_change: { id: number };
  };

  await open(page, `/deals/${deal.id}`);
  await expect(items(page).first()).toContainText(
    "Moved from Qualified to Proposal",
  );
  await expect(items(page).first()).toContainText("by Alice Moreau");
  await expect(page.getByText("Last changed by Alice Moreau")).toBeVisible();

  // Ben undoes it.
  const undone = await page.request.post(
    `http://127.0.0.1:${API_PORT}/api/deals/${deal.id}/undo`,
    { headers: await asBen(page), data: { stage_change_id: stage_change.id } },
  );
  expect(undone.ok()).toBe(true);
  await page.reload();
  await expect(
    items(page).filter({ hasText: "Moved from Qualified to Proposal" }),
  ).toHaveCount(0);
  await expect(page.getByText("Last changed by Ben Carter")).toBeVisible();
});
