// @ts-check
// Docusaurus Configuration

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Neo4j Applications',
  tagline: 'Neo4j 기반 애플리케이션 기획 및 가이드',
  favicon: 'img/favicon.ico',

  url: 'https://your-domain.com',
  baseUrl: '/',

  organizationName: 'your-org',
  projectName: 'neo4j-applications',

  onBrokenLinks: 'throw',
  onBrokenMarkdownLinks: 'warn',

  i18n: {
    defaultLocale: 'ko',
    locales: ['ko', 'en'],
  },

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          sidebarPath: require.resolve('./sidebars.js'),
          routeBasePath: '/',
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      navbar: {
        title: 'Neo4j Applications',
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'applicationsSidebar',
            position: 'left',
            label: 'Applications',
          },
          {
            href: 'https://github.com/your-org/neo4j',
            label: 'GitHub',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        copyright: `Copyright © ${new Date().getFullYear()} Neo4j Applications Project.`,
      },
    }),
};

module.exports = config;
