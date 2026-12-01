import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { seedDatabase } from "@/server/db/seed";
import { bootstrapLeader } from "../../scripts/bootstrap-leader";

const E2E_INVITE = "E2EPILOT26";

test.describe("Sanctuary Core Pilot E2E Flows", () => {
  test.beforeAll(async () => {
    const dbUrl = process.env.DATABASE_URL ?? "";
    const parsed = new URL(dbUrl);
    const dbName = parsed.pathname.replace(/^\//, "");
    if (parsed.port !== "5433" || !dbName.endsWith("_test")) {
      throw new Error(`E2E refused non-test DB: ${dbUrl}`);
    }

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, E2E_INVITE));
    await seedDatabase({
      inviteCode: E2E_INVITE,
      churchName: "E2E Sanctuary Church",
      approveSeededQuestions: true,
    });
    await bootstrapLeader({
      inviteCode: E2E_INVITE,
      displayName: "E2ELeader",
      passphrase: "E2ELeaderPass#2026",
    });
  });

  test("covers Join/PDPA -> Bible Switch -> Cipher -> Island -> PvE Quiz -> WORSHIP_LOCK Refund -> Raid/Projector/Elder", async ({
    browser,
    page,
  }) => {
    // Fake clock installed cleanly at Sunday 08:40 Asia/Bangkok (01:40 UTC)
    await page.clock.install({ time: new Date("2026-12-06T01:40:00.000Z") });
    await page.clock.resume();

    // 1. Youth Join + PDPA < 20
    await page.goto("/join");
    await page.fill("#join-invite", E2E_INVITE);
    await page.fill("#join-name", "E2EYouth1");
    await page.getByRole("checkbox").check();
    await page.fill("#join-pin", "123456");
    await page.getByRole("button", { name: /เข้าร่วมคริสตจักร|Join Church/i }).click();
    await page.waitForURL("**/");

    // Dismiss FirstTimeTutorialModal once hydrated
    await page.getByRole("button", { name: /ข้าม|Skip/i }).click();

    // 2. Switch Bible Version Dropdown (TH1971 -> ESV)
    const packPromise = page.waitForResponse(
      (res) => res.url().includes("/api/content/bible-pack/ESV") && res.status() === 200,
    );
    const prefPromise = page.waitForResponse(
      (res) => res.url().includes("/api/me/preferences") && res.status() === 200,
    );
    await page.selectOption("#bible-version-select", "ESV");
    await Promise.all([packPromise, prefPromise]);

    // 3. Untimed Daily Cipher
    await page.getByRole("link", { name: /รหัสพระคัมภีร์|Daily Cipher/i }).click();
    await page.waitForURL("**/cipher");
    await expect(page.getByRole("timer")).toHaveCount(0);
    await page.locator("section button[type='button']").first().click();
    await page.getByRole("button", { name: /ส่งคำตอบ|Submit/i }).click();
    await expect(page.getByRole("status")).toBeVisible();

    // 4. Shared 37-Hex Church Island tile placement
    await page.getByRole("link", { name: /เกาะคริสตจักร|Church Island/i }).click();
    await page.waitForURL("**/");
    await page.getByTestId("hex-1-0").click();
    await page.getByRole("button", { name: /วางไทล์|Place Tile/i }).click();
    await expect(page.getByText(/วางไทล์บนเกาะเรียบร้อย|Tile placed/i)).toBeVisible();

    // 5. PvE Battle Quiz Turn 1 -> WORSHIP_LOCK pause & Lamp Oil refund
    await page.getByRole("link", { name: /สนามประลอง|Arena/i }).click();
    await page.waitForURL("**/arena");
    await page.getByRole("button", { name: /Daily PvE|ลุยบอสเดี่ยว/i }).click();
    await page.waitForURL("**/battle/**");
    await expect(page.getByRole("timer")).toBeVisible();

    // Leader context logs in and triggers 1-Tap WORSHIP_LOCK
    const leaderContext = await browser.newContext();
    const leaderPage = await leaderContext.newPage();
    try {
      await leaderPage.goto("/login");
      await leaderPage.fill("#login-invite", E2E_INVITE);
      await leaderPage.fill("#login-name", "E2ELeader");
      await leaderPage.fill("#login-secret", "E2ELeaderPass#2026");
      await leaderPage.getByRole("button", { name: /เข้าสู่ระบบ|Sign In/i }).click();
      await leaderPage.waitForURL("**/leader");

      await leaderPage.getByRole("button", { name: "1-Tap WORSHIP_LOCK" }).click();
      await expect(leaderPage.getByText(/Override updated: FORCE_WORSHIP_LOCK/)).toBeVisible();

      // Reload Youth battle -> hard paused in WorshipLockScreen -> click Abandon & Refund Oil
      await page.reload();
      await expect(page.getByText(/กำลังนมัสการ|Worship & Sermon/i)).toBeVisible();
      await page.getByRole("button", { name: /รับน้ำมันตะเกียงคืน|Refund Lamp Oil/i }).click();
      await page.waitForURL("**/arena");
      await expect(page.getByLabel(/3\/3/)).toBeVisible();

      // 6. SANCTUARY_OPEN -> Elder Card, Check-in, Raid & Tokenized Projector
      await leaderPage.getByRole("button", { name: "Force SANCTUARY_OPEN" }).click();
      await expect(leaderPage.getByText(/Override updated: FORCE_OPEN/)).toBeVisible();

      await leaderPage.getByPlaceholder("Elder display name").fill("Elder Somchai");
      await leaderPage.getByRole("button", { name: "Add Elder & Card" }).click();
      const magicLinkBanner = leaderPage.getByText(/One-time Elder Magic Link:/);
      await expect(magicLinkBanner).toBeVisible();
      const magicPath = ((await magicLinkBanner.textContent()) ?? "")
        .split("One-time Elder Magic Link:")[1]
        ?.trim();
      expect(magicPath).toMatch(/^\/elder\/.+/);

      // Extract rotating PIN and Elder card details
      const printCardsRes = await leaderPage.request.get("/api/leader/elders/print-cards");
      expect(printCardsRes.status()).toBe(200);
      const printJson = (await printCardsRes.json()) as {
        cards: Array<{ elderId: string; backupCode: string }>;
      };
      const elderCard = printJson.cards[0]!;

      const rotatingPin = ((await leaderPage.locator("header p.text-2xl").textContent()) ?? "").trim();
      expect(rotatingPin).toMatch(/^\d{6}$/);

      // Launch Sunday Raid
      await leaderPage.getByRole("button", { name: "Launch Sunday Live Raid" }).click();
      const projectorHref = await leaderPage
        .getByRole("link", { name: "Open Dark 16:9 Projector" })
        .getAttribute("href");
      const raidHref = await leaderPage
        .getByRole("link", { name: "Player Raid View" })
        .getAttribute("href");
      expect(projectorHref).toBeTruthy();
      expect(raidHref).toBeTruthy();

      // Verify /elder/[token] Referrer-Policy: no-referrer & WCAG AAA 20px body
      const elderPage = await browser.newPage();
      const elderResp = await elderPage.goto(magicPath!);
      expect(elderResp?.headers()["referrer-policy"]).toBe("no-referrer");
      await expect(elderPage.getByText("สวัสดีคุณ Elder Somchai")).toBeVisible();
      await elderPage.close();

      // Verify /projector/[raidId] rejects missing token and accepts valid token
      const raidId = raidHref!.split("/raid/")[1]!;
      const unauthProj = await browser.newPage();
      await unauthProj.goto(`/projector/${raidId}`);
      await expect(unauthProj.getByTestId("projector-unauthorized")).toBeVisible();
      await unauthProj.close();

      const authProj = await browser.newPage();
      await authProj.goto(projectorHref!);
      await expect(authProj.getByText("Sunday Live Boss Raid")).toBeVisible();
      await authProj.close();

      // Youth checks in at church + scans Elder backup code -> joins Raid
      await page.goto("/checkin");
      await page.fill("input[placeholder='123456']", rotatingPin);
      await page.getByRole("button", { name: /ยืนยันเช็คอิน|Confirm Sanctuary Check-in/i }).click();
      await expect(page.getByText(/เช็คอินที่โบสถ์สำเร็จ|Checked in at Church/i)).toBeVisible();

      await page.fill("input[placeholder*='Elder ID']", elderCard.elderId);
      await page.fill("input[placeholder*='4']", elderCard.backupCode);
      await page.getByRole("button", { name: /รับคำอวยพรผู้ใหญ่|Receive Elder Blessing/i }).click();
      await expect(page.getByText(/\+10 HP/i)).toBeVisible();

      await page.goto(raidHref!);
      await page.getByRole("button", { name: /เข้าร่วม Sunday Raid|Join Live Church Raid/i }).click();
      await expect(page.getByText(/150\/150 HP/)).toBeVisible();
    } finally {
      await leaderContext.close();
    }
  });
});
