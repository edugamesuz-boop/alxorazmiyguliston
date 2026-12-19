import { getStore } from '@netlify/blobs';
import { createNodeApp } from '../../src/platform-node.mjs';
import { blobAdapter } from '../../src/store.mjs';

let app;
export default async (req) => {
  app ||= createNodeApp(blobAdapter(getStore({ name: 'school', consistency: 'strong' })));
  return app(req);
};

export const config = { path: '/api/*' };
