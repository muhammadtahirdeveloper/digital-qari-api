import bcrypt from "bcryptjs";
import { userRepo } from "../db/repositories/user.repo.js";
import { studentRepo } from "../db/repositories/student.repo.js";
import { ConflictError, UnauthorizedError } from "../utils/errors.js";
import type { RegisterRequest, AuthResponse } from "../types/api.types.js";
import type { FastifyInstance } from "fastify";

const SALT_ROUNDS = 10;

export function createAuthService(app: FastifyInstance) {
  return {
    async register(data: RegisterRequest): Promise<AuthResponse> {
      const existing = await userRepo.findByEmail(data.email);
      if (existing) {
        throw new ConflictError("Email already registered");
      }

      const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
      const user = await userRepo.create({
        email: data.email,
        passwordHash,
        name: data.name,
        role: data.role,
        timezone: data.timezone,
      });

      // If registering as student, create student record
      if (data.role === "student") {
        await studentRepo.create({ userId: user.id, age: data.age });
      }

      const token = app.jwt.sign({ userId: user.id, role: user.role }, { expiresIn: "7d" });

      return {
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
        token,
      };
    },

    async login(email: string, password: string): Promise<AuthResponse> {
      const user = await userRepo.findByEmail(email);
      if (!user) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const token = app.jwt.sign({ userId: user.id, role: user.role }, { expiresIn: "7d" });

      return {
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
        token,
      };
    },

    async refresh(userId: string): Promise<{ token: string }> {
      const user = await userRepo.findById(userId);
      if (!user) {
        throw new UnauthorizedError("User not found");
      }
      const token = app.jwt.sign({ userId: user.id, role: user.role }, { expiresIn: "7d" });
      return { token };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
