import { createInterface } from 'node:readline/promises';
import { addUser, changePassword, loadUsers } from './store.mjs';

const [command, name] = process.argv.slice(2);

if (command === 'list') {
  process.stdout.write(`${loadUsers().map(user => user.username).join('\n')}\n`);
  process.exit(0);
}

if (!name || (command !== 'add' && command !== 'pass')) {
  process.stderr.write('Uso: node server/users.mjs add USUARIO | pass USUARIO | list\n');
  process.exit(1);
}

const prompt = createInterface({ input: process.stdin, output: process.stderr });
const password = await prompt.question('Contraseña: ');
prompt.close();

try {
  if (command === 'add') addUser(name, password);
  else changePassword(name, password);
  process.stdout.write(`Listo: ${name}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
