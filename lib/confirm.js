import readline from 'readline';

export function canPrompt({ input = process.stdin, output = process.stdout } = {}) {
  return Boolean(input.isTTY && output.isTTY);
}

/** Asks a yes/no question, defaulting to no. Rejects when the prompt is closed unanswered. */
export async function confirm(question, { input = process.stdin, output = process.stdout } = {}) {
  const rl = readline.createInterface({ input, output });

  try {
    return await new Promise((resolve, reject) => {
      rl.question(`${question} (y/N) `, (answer) => resolve(/^y(es)?$/i.test(answer.trim())));
      rl.once('SIGINT', () => reject(new Error('Cancelled.')));
      rl.once('close', () => reject(new Error('Cancelled.')));
    });
  } finally {
    rl.close();
  }
}
