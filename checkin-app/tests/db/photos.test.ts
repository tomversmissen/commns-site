import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid, cas: Uid;

const insertPhoto = (uid: Uid, checkInId: string, n: number, size = { w: 1600, h: 1200 }) =>
  db.errorAs(
    uid,
    `insert into public.photos (user_id, check_in_id, storage_path, thumb_path, content_type, bytes, width, height)
     values ($1, $2, $3, $4, 'image/jpeg', 200000, $5, $6)`,
    [uid, checkInId, `${uid}/2027-01-05/p${n}.jpg`, `${uid}/2027-01-05/p${n}.thumb.jpg`, size.w, size.h],
  );

const checkInId = async (uid: Uid, day: string) =>
  (await db.admin<{ id: string }>("select id from public.check_ins where user_id = $1 and day = $2", [uid, day]))[0].id;

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2027-01-05", "20:00"));
  anna = await db.participant("Anna", { photos: true });
  bram = await db.participant("Bram"); // no photo consent
  cas = await db.participant("Cas", { photos: true });
  await db.submit(anna, "2027-01-05");
  await db.submit(bram, "2027-01-05");
  await db.submit(cas, "2027-01-05");
});

describe("adding a photo to a check-in", () => {
  it("works for your own open day, once per day", async () => {
    const ci = await checkInId(anna, "2027-01-05");
    expect(await insertPhoto(anna, ci, 1)).toBeNull();
    expect(await insertPhoto(anna, ci, 2)).toMatch(/row-level security/);
  });

  it("needs photo consent", async () => {
    const ci = await checkInId(bram, "2027-01-05");
    expect(await insertPhoto(bram, ci, 1)).toMatch(/row-level security/);
  });

  it("is not possible on someone else's check-in", async () => {
    const ci = await checkInId(bram, "2027-01-05");
    expect(await insertPhoto(cas, ci, 9)).toMatch(/row-level security/);
  });

  it("rejects photos larger than the maximum size", async () => {
    const ci = await checkInId(cas, "2027-01-05");
    expect(await insertPhoto(cas, ci, 3, { w: 4032, h: 3024 })).toMatch(/row-level security/);
  });

  it("is no longer possible once the day is closed, but deleting still is", async () => {
    await db.setClock(ams("2027-01-06", "12:00"));
    const ci = await checkInId(cas, "2027-01-05");
    expect(await insertPhoto(cas, ci, 4)).toMatch(/row-level security/);
    await db.setClock(ams("2027-01-05", "20:00"));
    expect(await insertPhoto(cas, ci, 5)).toBeNull();
    await db.setClock(ams("2027-01-08", "09:00"));
    await db.as(cas, "delete from public.photos where check_in_id = $1", [ci]);
    expect(await db.admin("select 1 from public.photos where check_in_id = $1", [ci])).toHaveLength(0);
    await db.setClock(ams("2027-01-05", "20:00"));
  });
});

describe("seeing photos", () => {
  it("other participants see a photo while the owner keeps photo consent", async () => {
    const ci = await checkInId(anna, "2027-01-05");
    expect(await db.as(bram, "select id from public.photos where check_in_id = $1", [ci])).toHaveLength(1);
    await db.as(anna, "select public.withdraw_consent('photos')");
    expect(await db.as(bram, "select id from public.photos where check_in_id = $1", [ci])).toHaveLength(0);
    // The owner still sees their own photo, so they can delete it.
    expect(await db.as(anna, "select id from public.photos where check_in_id = $1", [ci])).toHaveLength(1);
  });

  it("anonymous visitors see nothing", async () => {
    expect(await db.errorAs(null, "select id from public.photos")).toMatch(/permission denied/);
  });
});
