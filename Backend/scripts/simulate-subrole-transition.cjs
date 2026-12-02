// Read-only aggregate audit. Refuses every database except the isolated local copy.
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Church = require('../src/models/church.model');
const User = require('../src/models/user.model');

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('Falta MONGO_URI en Backend/.env');
  const dbName = new URL(uri).pathname.replace(/^\//, '').split('?')[0];
  if (dbName !== 'koinonia_synthetic_test_v2_local')
    throw new Error('Auditoría cancelada: solo se permite koinonia_synthetic_test_v2_local.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 12000 });
  const [churches, users] = await Promise.all([
    Church.find({ mergedInto: { $exists: false } })
      .select('_id active representatives representativeRoles')
      .lean(),
    User.find({}).select('_id role active').lean(),
  ]);
  const accountById = new Map(users.map((u) => [String(u._id), u]));
  let representativeCount = 0,
    repsWithoutExplicitSubrole = 0,
    churchesWithTeams = 0,
    teamsWithNoExplicitAdministrator = 0,
    teamsRelyingOnLegacyAdministratorFallback = 0,
    teamsWithoutCurrentAdministrator = 0;
  for (const church of churches) {
    const ids = [...new Set((church.representatives || []).map(String))];
    if (!ids.length) continue;
    churchesWithTeams++;
    const roleById = new Map((church.representativeRoles || []).map((r) => [String(r.user), r.subrole]));
    const members = ids.filter((id) => accountById.get(id)?.role === 'representative');
    representativeCount += members.length;
    repsWithoutExplicitSubrole += members.filter((id) => !roleById.has(id)).length;
    const explicitAdmins = members.filter((id) => roleById.get(id) === 'administrator').length;
    const legacyAdmins = members.filter((id) => !roleById.has(id)).length;
    if (!explicitAdmins) teamsWithNoExplicitAdministrator++;
    if (!explicitAdmins && legacyAdmins) teamsRelyingOnLegacyAdministratorFallback++;
    if (!explicitAdmins && !legacyAdmins) teamsWithoutCurrentAdministrator++;
  }
  console.log(JSON.stringify({
    database: dbName,
    mode: 'read-only simulation; no updates performed',
    churchesScanned: churches.length,
    activeChurchesScanned: churches.filter((c) => c.active).length,
    churchesWithTeams,
    representativesWithAccounts: representativeCount,
    representativesWithoutExplicitSubrole: repsWithoutExplicitSubrole,
    teamsWithNoExplicitAdministrator,
    teamsCurrentlyRelyingOnLegacyAdministratorFallback,
    teamsWithoutCurrentAdministrator,
    transitionRule: 'Do not remove the legacy fallback until every active team has at least one explicit administrator and every representative has a reviewed role.',
  }, null, 2));
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
