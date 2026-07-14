import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { credentials } from "@workspace/db/schema";
import type { Credential, CredentialProvider, CredentialStatus } from "./types";
import { encrypt, decrypt, maskSecret } from "./crypto";

type CredentialRow = typeof credentials.$inferSelect;

function rowToCredential(row: CredentialRow): Credential {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider as CredentialProvider,
    hint: row.hint,
    status: row.status as CredentialStatus,
    lastTestedAt: row.lastTestedAt?.toISOString() ?? null,
    testMessage: row.testMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class CredentialRepository {
  private static instance: CredentialRepository;
  static getInstance(): CredentialRepository {
    if (!CredentialRepository.instance)
      CredentialRepository.instance = new CredentialRepository();
    return CredentialRepository.instance;
  }

  async list(): Promise<Credential[]> {
    const rows = await db
      .select()
      .from(credentials)
      .orderBy(credentials.createdAt);
    return rows.map(rowToCredential);
  }

  async findById(id: string): Promise<Credential | null> {
    const rows = await db
      .select()
      .from(credentials)
      .where(eq(credentials.id, id));
    return rows[0] ? rowToCredential(rows[0]) : null;
  }

  /** Returns the plaintext value for internal use only — never send to client */
  async getDecryptedValue(id: string): Promise<string | null> {
    const rows = await db
      .select({ encryptedValue: credentials.encryptedValue })
      .from(credentials)
      .where(eq(credentials.id, id));
    if (!rows[0]) return null;
    return decrypt(rows[0].encryptedValue);
  }

  async create(
    name: string,
    provider: CredentialProvider,
    plainValue: string,
  ): Promise<Credential> {
    const rows = await db
      .insert(credentials)
      .values({
        id: uuidv4(),
        name,
        provider,
        encryptedValue: encrypt(plainValue),
        hint: maskSecret(plainValue),
        status: "untested",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return rowToCredential(rows[0]);
  }

  async update(
    id: string,
    name?: string,
    plainValue?: string,
  ): Promise<Credential | null> {
    const patch: Partial<typeof credentials.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (name !== undefined) patch.name = name;
    if (plainValue !== undefined) {
      patch.encryptedValue = encrypt(plainValue);
      patch.hint = maskSecret(plainValue);
      patch.status = "untested";
      patch.lastTestedAt = null;
      patch.testMessage = null;
    }
    const rows = await db
      .update(credentials)
      .set(patch)
      .where(eq(credentials.id, id))
      .returning();
    return rows[0] ? rowToCredential(rows[0]) : null;
  }

  async setTestResult(
    id: string,
    status: CredentialStatus,
    message: string,
  ): Promise<void> {
    await db
      .update(credentials)
      .set({
        status,
        testMessage: message,
        lastTestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(credentials.id, id));
  }

  async delete(id: string): Promise<boolean> {
    const result = await db
      .delete(credentials)
      .where(eq(credentials.id, id))
      .returning({ id: credentials.id });
    return result.length > 0;
  }
}

export const credentialRepository = CredentialRepository.getInstance();
