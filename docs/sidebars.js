/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  applicationsSidebar: [
    'intro',
    {
      type: 'category',
      label: '애플리케이션 기획서',
      items: [
        'applications/overview',
        'applications/social-network',
        'applications/recommendation-system',
        'applications/fraud-detection',
        'applications/knowledge-graph',
        'applications/it-infrastructure',
        'applications/supply-chain',
        'applications/healthcare',
      ],
    },
    {
      type: 'category',
      label: '튜토리얼',
      items: [
        'tutorials/getting-started',
      ],
    },
  ],
};

module.exports = sidebars;
