import type { NextConfig } from 'next';

/** Fixture paths for preview seeding; omit scratch and binary attachments from deploy traces. */
const sampleProjects = [
  './sample-workspace/projects/*/project.json',
  './sample-workspace/projects/*/graph.json',
  './sample-workspace/projects/*/artifacts/**',
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['pdf-parse'],
  outputFileTracingIncludes: {
    // Picomatch `contains` makes `'/'` match every route; use `/$` for the app root only.
    '/$': sampleProjects,
    '/api/workspace/\\[\\[\\.\\.\\.segments\\]\\]': sampleProjects,
  },
  outputFileTracingExcludes: {
    '/$': [
      '**/.env*',
      '**/.ember-preview/**',
      '**/scratch/**',
      '**/.ember/**',
      '**/sample-workspace/**/files/**',
      '**/release/**',
      '**/Ember_Forge_Redesign_Packet/**',
    ],
    '/api/workspace/\\[\\[\\.\\.\\.segments\\]\\]': [
      '**/.env*',
      '**/.ember-preview/**',
      '**/scratch/**',
      '**/.ember/**',
      '**/sample-workspace/**/files/**',
      '**/release/**',
    ],
    '/api/health': ['**/sample-workspace/**', '**/.ember-preview/**', '**/.env*', '**/release/**'],
    'next-server': ['**/.env*', '**/.ember-preview/**', '**/scratch/**', '**/sample-workspace/**'],
  },
};

export default nextConfig;