// Runs named checks and reports each one. The process ends with an error code if any fails.
async function runChecks(checks, only = '', context = undefined) {
  const names = Object.keys(checks).filter(name => name.includes(only));
  if (!names.length) {
    console.log('FAIL no check has a name with: ' + only);
    process.exitCode = 1;
  }
  for (const name of names) {
    try {
      const outcome = await checks[name](context);
      console.log(`ok   ${name}${outcome ? ': ' + outcome : ''}`);
    } catch (error) {
      console.log(`FAIL ${name}\n     ${error.message.split('\n').slice(0, 12).join('\n     ')}`);
      process.exitCode = 1;
    }
  }
}
module.exports = { runChecks };
