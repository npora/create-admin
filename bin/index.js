#!/usr/bin/env node

import { Command, Option } from 'commander';
import { createInterface } from 'node:readline/promises';
import { readFile } from 'node:fs/promises';
import ora from 'ora';
import chalk from 'chalk';
import { doctor, supportedNode, developmentConfig } from '../src/doctor.js';
import { createProject } from '../src/create-project.js';
import { FRAMEWORKS, resolveFramework, resolvePreset } from '../src/presets.js';

const pkg = JSON.parse(
  await readFile(new URL('../package.json', import.meta.url), 'utf8')
);
const program = new Command();
const onlineLinks = [
  ['官网', 'https://www.npora.live/'],
  ['数据库指南', 'https://www.npora.live/database/'],
  ['API 接入指南', 'https://www.npora.live/api-guide/'],
  ['Vue 后台演示', 'https://vue.npora.live/'],
  ['React 后台演示', 'https://react.npora.live/'],
  ['Request 控制台', 'https://request.npora.live/']
];

program
  .name('create-admin')
  .version(pkg.version)
  .description('创建 Vue 或 React 纯净后台项目')
  .argument('[project-name]', '项目名称，例如 my-admin')
  .option('-y, --yes', '无交互创建；未指定名称时使用 nova-admin-app')
  .option('--framework <framework>', '框架：vue（默认）、react')
  .option('--preset <preset>', '兼容参数，支持 starter')
  .addOption(new Option('--demo').hideHelp())
  .option('--ref <ref>', '模板分支或标签（默认为生成器同版本标签）')
  .option('--template-dir <directory>', '从本地模板创建，供离线开发和验证')
  .addHelpText(
    'after',
    `\ndoctor  在项目目录检查环境、依赖和 API 连接\n在线资源：\n${onlineLinks.map(([label, url]) => `  ${label} ${url}`).join('\n')}\n`
  )
  .action(async (projectName, options) => {
    if (projectName === 'doctor' && process.argv.length === 3) {
      for (const [ok, message] of await doctor()) {
        console.log(ok ? chalk.green('✓') : chalk.red('✗'), message);
        if (!ok) process.exitCode = 1;
      }
      return;
    }
    if (!supportedNode(process.versions.node))
      throw new Error('模板需要 Node.js 22.18+（22.x）或 24.11+，请先切换版本。');
    const preset = resolvePreset(options.preset, options.demo);
    let framework =
      options.framework === undefined ? undefined : resolveFramework(options.framework);
    let project;
    if (!projectName && !options.yes && !process.stdin.isTTY)
      throw new Error('请提供项目名称，或使用 --yes 采用默认名称。');
    if (
      process.stdin.isTTY &&
      !options.yes &&
      (!projectName || !framework)
    ) {
      const prompt = createInterface({
        input: process.stdin,
        output: process.stdout
      });
      try {
        if (!projectName)
          projectName =
            (await prompt.question('项目名称 (nova-admin-app): ')).trim() ||
            'nova-admin-app';
        if (!framework) {
          console.log('选择框架：\n  1. Vue（默认）\n  2. React');
          while (!framework) {
            const answer = (await prompt.question('请选择 (1): ')).trim() || '1';
            framework = { 1: 'vue', 2: 'react', vue: 'vue', react: 'react' }[answer];
            if (!Object.hasOwn(FRAMEWORKS, framework)) {
              framework = undefined;
              console.log('请输入 1、2 或框架名称。');
            }
          }
        }
      } finally {
        prompt.close();
      }
    }
    projectName ||= 'nova-admin-app';
    framework = resolveFramework(framework);
    const spinner = ora(
      options.templateDir ? '正在准备本地模板…' : '正在获取 Npora Admin 模板…'
    ).start();
    try {
      project = await createProject({
        projectName,
        ...options,
        preset,
        framework,
        ref: options.ref ?? `v${pkg.version}`
      });
      spinner.succeed('项目已创建');
      console.log(
        chalk.green(
          `\n${project.projectName} 初始化完成（${project.presetLabel}）。`
        )
      );
      console.log(`\n  cd ${project.projectName}\n`);
      console.log(
        '已生成纯净版。请查看项目 README.md 和 https://www.npora.live/api-guide/，自行安装依赖并配置后端。'
      );
      console.log(
        'MySQL 初始化使用 database/mysql/init.sh，已有数据库的升级步骤见 database/mysql/README.md。'
      );
      const { login, upstream, port } = await developmentConfig(project.directory, framework, {});
      console.log(`安装依赖后启动：npm run dev / pnpm dev / yarn dev → http://localhost:${port}/`);
      console.log(`默认开发代理：${login} → ${upstream}/auth/login`);
      console.log('诊断项目：npx @npora/create-admin doctor');
      console.log(chalk.bold.cyan('\n在线资源与演示'));
      for (const [label, url] of onlineLinks)
        console.log(`  ${chalk.bold(label)}  ${chalk.cyan(url)}`);
    } catch (error) {
      if (!project) spinner.fail('项目创建失败');
      else {
        console.error(
          `项目已保留在 ${project.directory}。请查看项目 README.md 继续配置。`
        );
      }
      throw error;
    }
  });

try {
  await program.parseAsync(process.argv);
} catch (error) {
  console.error(
    chalk.red(error.message || '创建失败，请检查模板和网络后重试。')
  );
  process.exitCode = 1;
}
