import { prisma } from "../client.js";

export const lessonRepo = {
  getParas() {
    return prisma.quranPara.findMany({
      orderBy: { id: "asc" },
      select: { id: true, name: true, nameAr: true, totalAyahs: true },
    });
  },

  getPara(paraId: number) {
    return prisma.quranPara.findUnique({
      where: { id: paraId },
      include: { ayahs: { orderBy: { seqInPara: "asc" } } },
    });
  },

  getAyahs(paraId: number, from?: number, to?: number) {
    return prisma.quranAyah.findMany({
      where: {
        paraId,
        ...(from !== undefined && to !== undefined
          ? { seqInPara: { gte: from, lte: to } }
          : {}),
      },
      orderBy: { seqInPara: "asc" },
    });
  },

  getAyah(paraId: number, seqInPara: number) {
    return prisma.quranAyah.findUnique({
      where: { paraId_seqInPara: { paraId, seqInPara } },
    });
  },

  getNamazSections() {
    return prisma.namazSection.findMany({
      orderBy: { orderIndex: "asc" },
      select: { id: true, title: true, titleAr: true, orderIndex: true },
    });
  },

  getNamazSection(id: number) {
    return prisma.namazSection.findUnique({ where: { id } });
  },
};
