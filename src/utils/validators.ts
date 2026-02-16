import { z } from "zod";

// ─── Auth ────────────────────────────────────────────

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(100),
  role: z.enum(["student", "parent", "admin"]),
  timezone: z.string().optional().default("Asia/Karachi"),
  age: z.number().int().min(3).max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// ─── Schedule ────────────────────────────────────────

export const createSlotSchema = z.object({
  studentId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  lessonType: z.enum(["quran", "namaz"]),
});

export const updateSlotSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  lessonType: z.enum(["quran", "namaz"]).optional(),
  isActive: z.boolean().optional(),
});

// ─── Session ─────────────────────────────────────────

export const sessionStartSchema = z.object({
  studentId: z.string().uuid(),
});

export const sessionEndSchema = z.object({
  reason: z.enum(["completed", "time_up", "manual", "error"]),
});

// ─── Student State ───────────────────────────────────

export const studentStateUpdateSchema = z.object({
  currentPara: z.number().int().min(1).max(30).optional(),
  currentAyah: z.number().int().min(1).optional(),
  weakAreas: z
    .array(z.object({ letter: z.string(), frequency: z.number(), lastSeen: z.string() }))
    .optional(),
  namazSection: z.number().int().min(1).optional(),
});

// ─── Report Issue ────────────────────────────────────

export const reportIssueSchema = z.object({
  type: z.enum(["mic", "network", "noise", "other"]),
  details: z.string().optional(),
});

// ─── Content Query ───────────────────────────────────

export const ayahQuerySchema = z.object({
  from: z.coerce.number().int().min(1).optional(),
  to: z.coerce.number().int().min(1).optional(),
});
