import ora from 'ora';
import chalk from 'chalk';
import path from 'path';
import fs from 'fs-extra';
import resolveShop from '../lib/resolve-shop.js';
import notLoggedIn from '../lib/not-logged-in.js';
import { planSync, applySync } from '../lib/sync-theme.js';
import { usesTailwind, buildTailwind } from '../lib/tailwind.js';
import { canPrompt, confirm } from '../lib/confirm.js';

function printList(title, lines) {
  console.log(title);

  for (const line of lines) {
    console.log(`  ${line}`);
  }
}

function fileCount(count) {
  return `${count} ${count === 1 ? 'file' : 'files'}`;
}

export default function registerPushCommand(program, api) {
  program
    .command('push')
    .description('Sync local theme to SellAuth')
    .requiredOption('--theme <themeId>', 'Theme ID')
    .option('--shop <shopId>', 'Shop ID (optional if only one shop exists)')
    .option('--yes', 'Delete files from SellAuth without asking')
    .option('--dry-run', 'Show what would be uploaded and deleted without changing SellAuth')
    .action(async (options) => {
      if (!api) return notLoggedIn();

      const spinner = ora();

      try {
        spinner.start('Resolving shop...');
        await resolveShop(api, options.shop);

        const themePath = path.join(process.cwd(), 'themes', options.theme);

        if (!(await fs.pathExists(themePath))) {
          throw new Error(`Local theme folder not found: ${themePath}`);
        }

        if (usesTailwind(themePath)) {
          spinner.text = 'Building Tailwind...';

          try {
            await buildTailwind(themePath);
          } catch (error) {
            throw new Error(`Tailwind build failed: ${error.message}`);
          }
        }

        spinner.text = 'Comparing with SellAuth...';

        const plan = await planSync({ api, themeId: options.theme, localPath: themePath });

        spinner.stop();

        if (plan.skipped.length > 0) {
          printList(
            chalk.yellow('⚠ Not synced:'),
            plan.skipped.map((item) => `${item.path} (${item.reason})`)
          );
        }

        if (options.dryRun) {
          printList(`To upload (${plan.uploads.length}):`, plan.uploads);
          printList(`To delete from SellAuth (${plan.deletes.length}):`, plan.deletes);
          console.log(chalk.gray('Dry run: nothing was changed on SellAuth.'));
          return;
        }

        let deletes = plan.deletes;

        if (deletes.length > 0) {
          printList(chalk.yellow('On SellAuth but not in your local folder:'), deletes);

          const approved =
            options.yes ||
            (canPrompt() && (await confirm(`Delete ${fileCount(deletes.length)} from SellAuth?`)));

          if (!approved) {
            console.log(chalk.gray('Kept on SellAuth. Run push with --yes to delete them.'));
            deletes = [];
          }
        }

        spinner.start('Syncing theme...');

        const result = await applySync({
          api,
          themeId: options.theme,
          localPath: themePath,
          uploads: plan.uploads,
          deletes,
          onProgress: (type, file) => {
            spinner.text = type === 'upload' ? `Uploading ${file}` : `Deleting ${file}`;
          },
        });

        const summary = `Uploaded: ${result.uploaded}, Deleted: ${result.deleted}`;

        spinner.stop();

        if (result.failed.length > 0) {
          printList(
            chalk.red(`❌ Failed (${result.failed.length}):`),
            result.failed.map((item) => `${item.file} (${item.reason})`)
          );
        }

        if (result.stopped) {
          const total = plan.uploads.length + deletes.length;
          const done = result.uploaded + result.deleted + result.failed.length;

          spinner.fail(
            `Sync stopped after ${done} of ${fileCount(total)}: ${result.stopped} (${summary})`
          );
          process.exitCode = 1;
        } else if (result.failed.length > 0) {
          spinner.fail(`Sync finished with errors. ${summary}, Failed: ${result.failed.length}`);
          process.exitCode = 1;
        } else {
          spinner.succeed(`Sync complete. ${summary}`);
        }
      } catch (error) {
        spinner.fail(error.response?.data?.message || error.message);
        process.exitCode = 1;
      }
    });
}
