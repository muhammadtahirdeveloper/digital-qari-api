import { lessonRepo } from "../db/repositories/lesson.repo.js";
import { NotFoundError } from "../utils/errors.js";
import type { QuranParaInfo, QuranAyahInfo, NamazSectionInfo } from "../types/api.types.js";

export const contentService = {
  async getParas(): Promise<QuranParaInfo[]> {
    return lessonRepo.getParas();
  },

  async getAyahs(paraId: number, from?: number, to?: number): Promise<QuranAyahInfo[]> {
    const para = await lessonRepo.getPara(paraId);
    if (!para) throw new NotFoundError("Para", String(paraId));

    const ayahs = await lessonRepo.getAyahs(paraId, from, to);
    return ayahs.map((a) => ({
      seqInPara: a.seqInPara,
      surahName: a.surahName,
      surahNum: a.surahNum,
      ayahNum: a.ayahNum,
      textAr: a.textAr,
      textSimple: a.textSimple,
    }));
  },

  async getNamazSections(): Promise<NamazSectionInfo[]> {
    const sections = await lessonRepo.getNamazSections();
    return sections.map((s) => ({
      id: s.id,
      title: s.title,
      titleAr: s.titleAr,
      orderIndex: s.orderIndex,
    }));
  },

  async getNamazSection(id: number) {
    const section = await lessonRepo.getNamazSection(id);
    if (!section) throw new NotFoundError("NamazSection", String(id));
    return section;
  },
};
