import ora from 'ora';
import chalk from 'chalk';
import resolveShop from '../lib/resolve-shop.js';
import notLoggedIn from '../lib/not-logged-in.js';

export default function registerCreateCommand(program, api) {
  program
    .command('create')
    .description('Create a new theme')
    .option('--shop <shopId>', 'Shop ID (optional if only one shop exists)')
    .requiredOption('--name <name>', 'Theme name')
    .option(
      '--template <templateId>',
      'Official template ID, or "empty" for a blank theme',
      'canvas'
    )
    .action(async function (options) {
      if (!api) return notLoggedIn();

      const spinner = ora();

      try {
        spinner.start('Resolving shop...');

        const shopId = await resolveShop(api, options.shop);

        spinner.text = 'Creating theme...';

        const template = options.template === 'empty' ? null : options.template;
        const response = await api.createTheme(shopId, options.name, template);

        spinner.stop();

        if (!response.success) {
          console.log(chalk.red('❌ Failed to create theme.'));
          console.log(response.message || 'Unknown error.');
          process.exitCode = 1;
          return;
        }

        console.log(chalk.green('🎉 Theme created successfully!'));
        console.log(`Run the following command to pull the theme files:`);
        console.log(
          chalk.cyan(
            `sellauth-theme pull --theme ${response.theme.id}` +
              (options.shop ? ` --shop ${options.shop}` : '')
          )
        );
      } catch (error) {
        if (spinner.isSpinning) spinner.stop();

        console.log(chalk.red('❌ Error creating theme.'));
        console.log(error.response?.data?.message || error.message);
        process.exitCode = 1;
      }
    });
}
