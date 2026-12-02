import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { UserRole } from "../src/generated/prisma/enums";
import { DEFAULT_HUB_ID } from "../src/lib/hubs";

const testAccountDefinitions = [
  {
    role: UserRole.ADMIN,
    emailKey: "TEST_ADMIN_EMAIL",
    passwordKey: "TEST_ADMIN_PASSWORD",
    firstName: "Test",
    lastName: "Admin",
  },
  {
    role: UserRole.INSTRUCTOR,
    emailKey: "TEST_INSTRUCTOR_EMAIL",
    passwordKey: "TEST_INSTRUCTOR_PASSWORD",
    firstName: "Test",
    lastName: "Instructor",
    employeeCode: "TEST-EMP-001",
  },
  {
    role: UserRole.STUDENT,
    emailKey: "TEST_STUDENT_EMAIL",
    passwordKey: "TEST_STUDENT_PASSWORD",
    firstName: "Test",
    lastName: "Student",
    studentCode: "TEST-STUDENT-001",
  },
] as const;

function readTestAccountSetting(key: string) {
  const value = process.env[key]?.trim();
  return value || undefined;
}

async function seedTestAccounts(prisma: PrismaClient) {
  if (process.env.SEED_TEST_ACCOUNTS?.trim().toLowerCase() !== "true") {
    console.log("Test accounts skipped. Set SEED_TEST_ACCOUNTS=true to enable.");
    return;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Test accounts cannot be seeded in production.");
  }

  const accounts = testAccountDefinitions.map((definition) => {
    const email = readTestAccountSetting(definition.emailKey)?.toLowerCase();
    const password = readTestAccountSetting(definition.passwordKey);

    if (!email || !password) {
      throw new Error(
        `Set both ${definition.emailKey} and ${definition.passwordKey} in .env to enable test accounts.`,
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(`${definition.emailKey} must be a valid email address.`);
    }

    const passwordBytes = Buffer.byteLength(password, "utf8");

    if (passwordBytes < 12 || passwordBytes > 72) {
      throw new Error(
        `${definition.passwordKey} must be 12-72 UTF-8 bytes for bcrypt.`,
      );
    }

    return { ...definition, email, password };
  });

  const emails = new Set(accounts.map((account) => account.email));

  if (emails.size !== accounts.length) {
    throw new Error("Each test account must use a different email address.");
  }

  for (const account of accounts) {
    const existingUser = await prisma.user.findUnique({
      where: { email: account.email },
      select: {
        role: true,
        isActive: true,
        student: { select: { id: true } },
        instructor: { select: { id: true } },
      },
    });

    if (existingUser) {
      if (existingUser.role !== account.role || !existingUser.isActive) {
        throw new Error(
          `The email configured for test role ${account.role} is already assigned to a different or inactive account.`,
        );
      }

      if (account.role === UserRole.STUDENT && !existingUser.student) {
        throw new Error(
          "The configured test Student account does not have a student profile.",
        );
      }

      if (account.role === UserRole.INSTRUCTOR && !existingUser.instructor) {
        throw new Error(
          "The configured test Instructor account does not have an instructor profile.",
        );
      }

      console.log(`Test ${account.role} account is already ready.`);
      continue;
    }

    const passwordHash = await bcrypt.hash(account.password, 12);

    await prisma.user.create({
      data: {
        hubId: DEFAULT_HUB_ID,
        firstName: account.firstName,
        lastName: account.lastName,
        email: account.email,
        passwordHash,
        role: account.role,
        isActive: true,
        ...(account.role === UserRole.STUDENT
          ? {
              student: {
                create: {
                  studentCode: account.studentCode,
                },
              },
            }
          : {}),
        ...(account.role === UserRole.INSTRUCTOR
          ? {
              instructor: {
                create: {
                  employeeCode: account.employeeCode,
                },
              },
            }
          : {}),
      },
    });

    console.log(`Test ${account.role} account is ready.`);
  }
}

async function main() {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set a valid INITIAL_ADMIN_EMAIL in .env");
  }

  if (!password) {
    throw new Error("Set INITIAL_ADMIN_PASSWORD in .env");
  }

  const passwordBytes = Buffer.byteLength(password, "utf8");

  if (passwordBytes < 12 || passwordBytes > 72) {
    throw new Error(
      "INITIAL_ADMIN_PASSWORD must be 12-72 UTF-8 bytes for bcrypt. Set a new private password in .env.",
    );
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { role: true, isActive: true },
    });

    if (existingUser) {
      if (existingUser.role !== "SUPER_ADMIN" || !existingUser.isActive) {
        throw new Error(
          "The configured initial-admin email already belongs to a non-active Super Admin account.",
        );
      }

      console.log("The initial Super Admin account is already ready.");
    } else {
      const passwordHash = await bcrypt.hash(password, 12);

      await prisma.user.create({
        data: {
          hubId: DEFAULT_HUB_ID,
          firstName: "System",
          lastName: "Administrator",
          email,
          passwordHash,
          role: UserRole.SUPER_ADMIN,
          isActive: true,
        },
      });

      console.log("The initial Super Admin account is ready.");
    }

    await seedTestAccounts(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Could not create the initial Super Admin:", error);
  process.exitCode = 1;
});
