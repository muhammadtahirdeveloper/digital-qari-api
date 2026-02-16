import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
const { hash } = bcrypt;

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // ─── Seed Quran Content ────────────────────────────
  const paraIndexPath = join(__dirname, "..", "content", "quran", "para-index.json");
  const paraIndex: Array<{ id: number; name: string; nameAr: string; totalAyahs: number }> = JSON.parse(
    readFileSync(paraIndexPath, "utf-8")
  );

  for (const para of paraIndex) {
    await prisma.quranPara.upsert({
      where: { id: para.id },
      update: { name: para.name, nameAr: para.nameAr, totalAyahs: para.totalAyahs },
      create: para,
    });

    // Load ayahs if para file exists
    const paraFilePath = join(__dirname, "..", "content", "quran", "paras", `para-${String(para.id).padStart(2, "0")}.json`);
    try {
      const ayahs: Array<{
        seqInPara: number;
        surahNum: number;
        surahName: string;
        ayahNum: number;
        textAr: string;
        textSimple: string;
      }> = JSON.parse(readFileSync(paraFilePath, "utf-8"));

      for (const ayah of ayahs) {
        await prisma.quranAyah.upsert({
          where: { paraId_seqInPara: { paraId: para.id, seqInPara: ayah.seqInPara } },
          update: {
            surahNum: ayah.surahNum,
            surahName: ayah.surahName,
            ayahNum: ayah.ayahNum,
            textAr: ayah.textAr,
            textSimple: ayah.textSimple,
          },
          create: {
            paraId: para.id,
            ...ayah,
          },
        });
      }
      console.log(`  Loaded ${ayahs.length} ayahs for Para ${para.id}`);
    } catch {
      // Para file doesn't exist yet — skip
    }
  }

  // ─── Seed Namaz Sections ───────────────────────────
  const namazPath = join(__dirname, "..", "content", "namaz", "asaan-namaz.json");
  try {
    const sections: Array<{
      title: string;
      titleAr?: string;
      content: string;
      audioRef?: string;
      orderIndex: number;
    }> = JSON.parse(readFileSync(namazPath, "utf-8"));

    for (const section of sections) {
      await prisma.namazSection.upsert({
        where: { orderIndex: section.orderIndex },
        update: { title: section.title, titleAr: section.titleAr, content: section.content },
        create: section,
      });
    }
    console.log(`  Loaded ${sections.length} Namaz sections`);
  } catch {
    console.log("  No Namaz content file found — skipping");
  }

  // ─── Seed Demo Users ──────────────────────────────
  const adminPassword = await hash("admin123", 10);
  const studentPassword = await hash("student123", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@digitalqari.com" },
    update: {},
    create: {
      email: "admin@digitalqari.com",
      passwordHash: adminPassword,
      name: "Admin",
      role: "admin",
    },
  });
  console.log(`  Admin user: ${adminUser.email}`);

  const studentUser = await prisma.user.upsert({
    where: { email: "student@digitalqari.com" },
    update: {},
    create: {
      email: "student@digitalqari.com",
      passwordHash: studentPassword,
      name: "Ahmed",
      role: "student",
    },
  });

  // Create student record
  const student = await prisma.student.upsert({
    where: { userId: studentUser.id },
    update: {},
    create: {
      userId: studentUser.id,
      age: 10,
    },
  });

  // Create demo schedule (4 Quran + 1 Namaz)
  const days = [
    { dayOfWeek: 1, lessonType: "quran" },
    { dayOfWeek: 2, lessonType: "quran" },
    { dayOfWeek: 3, lessonType: "namaz" },
    { dayOfWeek: 4, lessonType: "quran" },
    { dayOfWeek: 5, lessonType: "quran" },
  ];

  for (const day of days) {
    const existing = await prisma.schedule.findFirst({
      where: { studentId: student.id, dayOfWeek: day.dayOfWeek },
    });
    if (!existing) {
      await prisma.schedule.create({
        data: {
          studentId: student.id,
          dayOfWeek: day.dayOfWeek,
          startTime: "16:00",
          endTime: "16:30",
          lessonType: day.lessonType,
        },
      });
    }
  }

  console.log(`  Student user: ${studentUser.email} (${student.id})`);
  console.log(`  Schedule: 5 days/week created`);
  console.log("Seeding complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
