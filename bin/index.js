#!/usr/bin/env node

import { Command } from 'commander';
import { getConfig } from '../lib/config.js';
import SellAuthAPI from '../lib/sellauth-api.js';

import registerLoginCommand from '../commands/login.js';
import registerCreateCommand from '../commands/create.js';
import registerPullCommand from '../commands/pull.js';
import registerPushCommand from '../commands/push.js';
import registerWatchCommand from '../commands/watch.js';
import registerApplyCommand from '../commands/apply.js';
import registerListIdsCommand from '../commands/listIds.js';

const program = new Command();

program.name('sellauth-theme').description('SellAuth Theme CLI').version('0.1.42');

program
  .command('help')
  .description('Display help information')
  .action(() => {
    program.outputHelp();
  });

async function bootstrap() {
  const config = getConfig();

  let api = null;

  if (config?.apiKey) {
    api = new SellAuthAPI({
      apiKey: config.apiKey,
    });
  }

  registerLoginCommand(program, api);
  registerCreateCommand(program, api);
  registerPullCommand(program, api);
  registerPushCommand(program, api);
  registerWatchCommand(program, api);
  registerApplyCommand(program, api);
  registerListIdsCommand(program, api);

  await program.parseAsync(process.argv);
}

bootstrap();
