import chalk from 'chalk';

export default function notLoggedIn() {
  console.log(chalk.red('❌ Not logged in.'));
  console.log('Run: sellauth-theme login');
  process.exitCode = 1;
}
