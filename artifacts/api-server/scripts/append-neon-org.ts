/**
 * One-off script: append |org:<id> to the stored Neon credential value.
 * Run: pnpm exec tsx scripts/append-neon-org.ts <credential-id> <org-id>
 */
import { credentialRepository } from "../src/credential-vault/credential-repository";

const [, , credId, orgId] = process.argv;
if (!credId || !orgId) {
  console.error("Usage: tsx scripts/append-neon-org.ts <cred-id> <org-id>");
  process.exit(1);
}

async function run() {
  const cred = await credentialRepository.findById(credId);
  if (!cred) { console.error("Credential not found:", credId); process.exit(1); }

  const current = await credentialRepository.getDecryptedValue(credId);
  if (!current) { console.error("Could not decrypt credential"); process.exit(1); }

  // Strip any existing |org: suffix before appending the new one
  const base = current.replace(/\|org:[^\s]+$/, "").trim();
  const newValue = `${base}|org:${orgId}`;

  await credentialRepository.update(credId, cred.name, newValue);
  console.log(`✓ Credential "${cred.name}" updated — org_id set to ${orgId}`);
}

run().catch((e) => { console.error(e); process.exit(1); });
